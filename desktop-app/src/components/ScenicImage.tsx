export function ScenicImage({ kind }: { kind: "beach" | "fruit" }) {
  if (kind === "beach") {
    return (
      <div className="relative h-full w-full overflow-hidden rounded-[22px]">
        <div className="absolute inset-0 bg-[linear-gradient(180deg,#90caf9_0%,#b6e0fb_33%,#80deea_50%,#d2f0f7_60%,#efd8b2_76%,#f7ead6_100%)]" />
        <div className="absolute left-0 top-[58%] h-[60%] w-[72%] -rotate-6 rounded-[48%] bg-[linear-gradient(140deg,#e6d0aa_0%,#f4e9d2_70%)]" />
        <div className="absolute right-0 top-[46%] h-[56%] w-[46%] rounded-[50%] bg-[linear-gradient(180deg,#58c8df_0%,#86e6f0_50%,#e0f8fa_100%)]" />
        <div className="absolute left-[10%] top-[16%] h-[44%] w-[4px] rounded-full bg-[#7f552b]" />
        <div className="absolute left-[16%] top-[12%] h-[48%] w-[4px] rounded-full bg-[#85572d]" />
        <div className="absolute left-[24%] top-[10%] h-[52%] w-[4px] rounded-full bg-[#7c5329]" />
        <div className="absolute left-[6%] top-[8%] h-10 w-14 rounded-full bg-[#2f8d5d]/90 blur-[1px]" />
        <div className="absolute left-[12%] top-[6%] h-12 w-16 rounded-full bg-[#378d4c]/90 blur-[1px]" />
        <div className="absolute left-[18%] top-[4%] h-14 w-16 rounded-full bg-[#3e9b55]/90 blur-[1px]" />
        <div className="absolute left-[22%] top-[8%] h-11 w-14 rounded-full bg-[#4aa55a]/90 blur-[1px]" />
        <div className="absolute left-[30%] top-[12%] h-12 w-16 rounded-full bg-[#41954f]/85 blur-[1px]" />
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[22px] bg-[linear-gradient(135deg,#5b9fa9_0%,#6fa7b0_48%,#4f7b89_100%)]">
      <div className="absolute inset-[12%_12%_18%_12%] rounded-[50%] bg-[radial-gradient(circle_at_50%_45%,#fff0c2_0%,#f4e39e_32%,#d7b870_58%,#a37f46_90%)] shadow-[0_24px_35px_rgba(56,35,5,0.2)]" />
      <div className="absolute left-[8%] top-[14%] h-12 w-20 rotate-[18deg] rounded-full bg-[linear-gradient(135deg,#f7bf20_0%,#ffdd67_70%,#ffbf0d_100%)] shadow-[0_10px_20px_rgba(125,72,0,0.18)]" />
      <div className="absolute bottom-[16%] left-[18%] h-10 w-16 -rotate-[20deg] rounded-full bg-[linear-gradient(135deg,#ffca30_0%,#f5db6d_100%)]" />
      <div className="absolute left-[34%] top-[10%] h-14 w-14 rounded-full bg-[radial-gradient(circle_at_35%_35%,#fef29c_0%,#f2dc58_32%,#dbb42d_80%)]" />
      <div className="absolute left-[52%] top-[10%] h-12 w-12 rounded-full bg-[radial-gradient(circle_at_35%_35%,#fca5a5_0%,#d9485b_60%,#ab123d_100%)]" />
      <div className="absolute left-[64%] top-[16%] h-14 w-14 rounded-full bg-[radial-gradient(circle_at_35%_35%,#ffd39c_0%,#f08c2b_64%,#cb5d16_100%)]" />
      <div className="absolute right-[10%] top-[14%] h-16 w-16 rounded-full bg-[radial-gradient(circle_at_35%_35%,#fafafa_0%,#efe5d6_35%,#b08968_100%)]" />
      <div className="absolute right-[3%] top-[8%] h-[4.5rem] w-[4.5rem] rounded-full bg-[radial-gradient(circle_at_35%_35%,#5b4638_0%,#402f24_55%,#22160f_100%)]" />
      <div className="absolute bottom-[22%] left-[42%] h-16 w-16 rounded-full bg-[radial-gradient(circle_at_35%_35%,#ffe6f0_0%,#ff8ec0_35%,#d71b75_100%)]" />
      <div className="absolute left-[10%] top-[6%] h-7 w-12 rotate-[10deg] rounded-full bg-[#5b8b3c]" />
      <div className="absolute right-[20%] bottom-[18%] h-10 w-8 rotate-[25deg] rounded-full bg-[#6f9f52]" />
    </div>
  );
}
