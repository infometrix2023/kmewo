"use client";

import { useSiteContent } from "@/lib/data/siteContentStore";

export function StatsBanner() {
  const { content } = useSiteContent("homepage");

  const m1Value = content?.impactMetrics?.[0]?.value || "10,000+";
  const m1Label = content?.impactMetrics?.[0]?.label?.replace("\n", " ") || "Members Supported";

  const m2Value = content?.impactMetrics?.[1]?.value || "500+";
  const m2Label = content?.impactMetrics?.[1]?.label?.replace("\n", " ") || "Families Reached";

  const m3Value = content?.impactMetrics?.[2]?.value || "25+";
  const m3Label = content?.impactMetrics?.[2]?.label?.replace("\n", " ") || "Programs Conducted";

  const m4Value = content?.impactMetrics?.[3]?.value || "₹XX L+";
  const m4Label = content?.impactMetrics?.[3]?.label?.replace("\n", " ") || "Contributions Managed";

  return (
    <section className="bg-[#062d27] text-white py-10 lg:py-14 relative overflow-hidden">
      {/* Background image & gradient overlays */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        {/* Plant and cupping hands positioned on the left-center */}
        <div className="absolute inset-y-0 left-0 w-full sm:w-[75%] lg:w-[62%] overflow-hidden">
          <img
            src="/our-impact.png"
            alt=""
            className="w-full h-full object-cover object-[62%_center]"
          />
          {/* Smooth fade to dark green on the right of the image */}
          <div className="absolute inset-y-0 right-0 w-1/3 bg-gradient-to-r from-transparent to-[#062d27]" />
        </div>

        {/* Green tint overlays for high contrast and seamless integration */}
        <div className="absolute inset-0 bg-[#062d27]/70" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#062d27]/85 via-transparent to-[#062d27]/90" />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">

          {/* Left: Section Header */}
          <div className="lg:col-span-4 space-y-2 text-center lg:text-left">
            <h2
              className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-tight"
              style={{ fontFamily: 'var(--font-serif, "Playfair Display", Georgia, serif)' }}
            >
              Our Impact
            </h2>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed max-w-sm mx-auto lg:mx-0">
              Creating meaningful change in communities across regions.
            </p>
          </div>

          {/* Right: 4 Metrics with Icons */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            {[
              { value: m1Value, label: m1Label, pos: "0% 50%" },
              { value: m2Value, label: m2Label, pos: "33.333% 50%" },
              { value: m3Value, label: m3Label, pos: "66.666% 50%" },
              { value: m4Value, label: m4Label, pos: "100% 50%" },
            ].map((metric, idx) => (
              <div key={idx} className="flex flex-col items-center">
                <div
                  role="img"
                  aria-label={metric.label}
                  className="w-11 h-11 mb-2.5 bg-no-repeat"
                  style={{
                    backgroundImage: "url('/home-icons.png')",
                    backgroundSize: "400% auto",
                    backgroundPosition: metric.pos,
                  }}
                />
                <span className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  {metric.value}
                </span>
                <span className="text-xs sm:text-sm text-white/80 font-normal mt-1">
                  {metric.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
