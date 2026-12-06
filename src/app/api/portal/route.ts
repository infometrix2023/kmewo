import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET() {
  try {
    const [members, associates, installments, auditLogs] = await Promise.all([
      prisma.member.findMany({ orderBy: { joinedDate: "desc" } }),
      prisma.associate.findMany({ orderBy: { joinedDate: "desc" } }),
      prisma.paymentInstallment.findMany({ orderBy: { installmentNo: "asc" } }),
      prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    ]);

    return NextResponse.json({
      success: true,
      members,
      associates,
      installments,
      auditLogs,
    });
  } catch (error) {
    console.error("Fetch portal data error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load portal data from database" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action } = body;

    // 1. Submit payment by member
    if (action === "submit_payment") {
      const { installmentId, paymentMode, utrReference, remarks, paidDate } = body;
      const updated = await prisma.paymentInstallment.update({
        where: { id: installmentId },
        data: {
          status: "MEMBER_PAID",
          paymentMode,
          utrReference,
          remarks,
          paidDate: paidDate || new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
        },
      });

      // Add audit log
      await prisma.auditLog.create({
        data: {
          id: `AUD-${Date.now()}`,
          timestamp: "Just now",
          action: "Payment Submitted via " + (paymentMode || "Digital"),
          performedBy: `${updated.memberName} (Member)`,
          target: `Installment #${updated.installmentNo} (₹${updated.amount.toLocaleString("en-IN")})`,
          statusBadge: "MEMBER_PAID",
        },
      });

      return NextResponse.json({ success: true, installment: updated });
    }

    // 2. Associate verification
    if (action === "verify_payment") {
      const { installmentId, associateName, remarks } = body;
      const updated = await prisma.paymentInstallment.update({
        where: { id: installmentId },
        data: {
          status: "ASSOCIATE_VERIFIED",
          associateVerifiedAt: `${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} by ${associateName}`,
          remarks: remarks || undefined,
        },
      });

      // Add audit log
      await prisma.auditLog.create({
        data: {
          id: `AUD-${Date.now()}`,
          timestamp: "Just now",
          action: "Associate Verification Approved",
          performedBy: `${associateName} (Associate)`,
          target: `Installment #${updated.installmentNo} for ${updated.memberName}`,
          statusBadge: "ASSOCIATE_VERIFIED",
        },
      });

      return NextResponse.json({ success: true, installment: updated });
    }

    if (action === "confirm_payment" || action === "cancel_payment_approval") {
      const { installmentId, adminName, adminId, password, approvalVersion } = body;
      const isCancellation = action === "cancel_payment_approval";
      if (typeof installmentId !== "string" || !installmentId) {
        return NextResponse.json({ success: false, error: "An installment is required." }, { status: 400 });
      }

      let performedBy = typeof adminName === "string" && adminName ? adminName : "Central Admin";
      if (isCancellation) {
        if (typeof adminId !== "string" || typeof password !== "string") {
          return NextResponse.json({ success: false, error: "Enter your admin password." }, { status: 400 });
        }
        const admin = await prisma.user.findUnique({ where: { id: adminId } });
        if (!admin || admin.role !== "ADMIN" || admin.password !== password.trim()) {
          return NextResponse.json({ success: false, error: "The admin password could not be verified." }, { status: 403 });
        }
        performedBy = admin.name;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const payment = await tx.paymentInstallment.findUnique({ where: { id: installmentId } });
        if (!payment) return null;

        const approvalAuditId = (version: Date, previousStatus: string) =>
          `AUD-CONFIRM-${payment.id}-${version.getTime()}-${previousStatus}`;
        let status = "ADMIN_CONFIRMED";
        let adminConfirmedAt: string | null = `${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} by ${performedBy}`;
        if (isCancellation) {
          if (payment.status !== "ADMIN_CONFIRMED" || payment.updatedAt.toISOString() !== approvalVersion) return null;

          // The confirmation audit ID records the exact prior stage without a schema change.
          const memberApproval = await tx.auditLog.findUnique({
            where: { id: approvalAuditId(payment.updatedAt, "MEMBER_APPROVED") },
            select: { id: true },
          });
          status = memberApproval ? "MEMBER_APPROVED" : "ASSOCIATE_VERIFIED";
          adminConfirmedAt = null;
        } else if (payment.status !== "MEMBER_APPROVED" && payment.status !== "ASSOCIATE_VERIFIED") {
          return null;
        }

        const changed = await tx.paymentInstallment.updateMany({
          where: { id: installmentId, status: payment.status, updatedAt: payment.updatedAt },
          data: { status, adminConfirmedAt },
        });
        if (changed.count === 0) return null;

        const installment = await tx.paymentInstallment.findUniqueOrThrow({ where: { id: installmentId } });
        await tx.auditLog.create({
          data: {
            id: isCancellation ? `AUD-${randomUUID()}` : approvalAuditId(installment.updatedAt, payment.status),
            timestamp: "Just now",
            action: isCancellation ? "Admin Canceled Payment Approval" : "Admin Final Confirmation",
            performedBy,
            target: `Installment #${installment.installmentNo} for ${installment.memberName}`,
            statusBadge: status,
          },
        });
        return installment;
      });

      if (!updated) {
        return NextResponse.json(
          { success: false, error: "This installment changed or is no longer eligible. Review its current status and try again." },
          { status: 409 }
        );
      }
      return NextResponse.json({ success: true, installment: updated });
    }

    // 4. Assign Associate
    if (action === "assign_associate") {
      const { memberId, associateId, associateName } = body;
      const updatedMember = await prisma.member.update({
        where: { id: memberId },
        data: {
          assignedAssociateId: associateId,
          assignedAssociateName: associateName,
        },
      });

      // Update associate's assigned member count
      await prisma.associate.update({
        where: { id: associateId },
        data: {
          assignedMembersCount: { increment: 1 },
        },
      });

      // Add audit log
      await prisma.auditLog.create({
        data: {
          id: `AUD-${Date.now()}`,
          timestamp: "Just now",
          action: "Associate Assigned",
          performedBy: "Admin Portal",
          target: `${updatedMember.name} assigned to ${associateName}`,
          statusBadge: "SUCCESS",
        },
      });

      return NextResponse.json({ success: true, member: updatedMember });
    }

    // 5. Add custom audit log
    if (action === "add_audit_log") {
      const { action: logAction, performedBy, target, statusBadge } = body;
      const createdLog = await prisma.auditLog.create({
        data: {
          id: `AUD-${Date.now()}`,
          timestamp: "Just now",
          action: logAction,
          performedBy,
          target,
          statusBadge: statusBadge || "INFO",
        },
      });
      return NextResponse.json({ success: true, log: createdLog });
    }

    // 6. Member approves receipt (🟢 Green)
    if (action === "approve_receipt") {
      const { installmentId } = body;
      const updated = await prisma.paymentInstallment.update({
        where: { id: installmentId },
        data: {
          status: "MEMBER_APPROVED",
          remarks: "Member verified and approved receipt handed over by associate.",
        },
      });
      return NextResponse.json({ success: true, installment: updated });
    }

    // 7. Associate records field cash collection
    if (action === "record_cash") {
      const { installment } = body;
      const created = await prisma.paymentInstallment.create({
        data: {
          id: installment.id || `PAY-FLD-${Date.now()}`,
          memberId: installment.memberId,
          memberName: installment.memberName,
          associateId: installment.associateId,
          associateName: installment.associateName,
          installmentNo: installment.installmentNo,
          totalInstallments: installment.totalInstallments,
          amount: installment.amount,
          dueDate: installment.dueDate || "Field Collection",
          paidDate: installment.paidDate || new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
          status: "ASSOCIATE_VERIFIED",
          paymentMode: "CASH",
          utrReference: installment.utrReference,
          associateVerifiedAt: installment.associateVerifiedAt,
          remarks: installment.remarks,
        },
      });
      return NextResponse.json({ success: true, installment: created });
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Portal mutation error:", error);
    return NextResponse.json({ success: false, error: "Database operation failed" }, { status: 500 });
  }
}
