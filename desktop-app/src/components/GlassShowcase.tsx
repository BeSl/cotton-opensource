import { motion } from "framer-motion";
import {
  Bell,
  ChevronDown,
  Circle,
  Files,
  Link2,
  Mic,
  MoreVertical,
  Phone,
  Search,
  Settings2,
  Star,
  UserPlus,
  Video,
} from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";

type ChatItem = {
  title: string;
  subtitle: string;
  time: string;
  unread?: number;
  accent: string;
  image?: string;
};

const chats: ChatItem[] = [
  { title: "Product Team", subtitle: "Diana: Check the new mockups", time: "09:41", unread: 3, accent: "linear-gradient(135deg,#8d7cf8,#f3a6d6)" },
  { title: "Design Squad", subtitle: "Kevin: Looks great!", time: "09:32", unread: 2, accent: "linear-gradient(135deg,#0b1020,#7b8cff)" },
  { title: "Emma Watson", subtitle: "You: See you tomorrow!", time: "Yesterday", accent: "linear-gradient(135deg,#e7c7b3,#9b6f59)" },
  { title: "Marketing", subtitle: "Jake: New campaign is live", time: "Tue", unread: 5, accent: "linear-gradient(135deg,#65e1a4,#60a5fa)" },
  { title: "Andrew Smith", subtitle: "Call ended · 12m 45s", time: "Mon", accent: "linear-gradient(135deg,#f1c59a,#5b8bf7)" },
  { title: "Night Owls", subtitle: "Thomas: GIF", time: "Mon", unread: 8, accent: "linear-gradient(135deg,#7f6cff,#c084fc)" },
  { title: "Project Phoenix", subtitle: "You: Updated the documents", time: "Sun", accent: "linear-gradient(135deg,#5f4ae0,#3b2b88)" },
  { title: "Olivia Brown", subtitle: "Typing...", time: "Sun", accent: "linear-gradient(135deg,#f5c7c4,#d97706)" },
];

const media = Array.from({ length: 8 }).map((_, index) => ({
  hue: [214, 222, 316, 205, 14, 256, 184, 32][index],
  label: String(index + 1),
}));

export function GlassShowcase() {
  const [selectedChat, setSelectedChat] = useState(chats[0].title);
  const selected = useMemo(
    () => chats.find((chat) => chat.title === selectedChat) ?? chats[0],
    [selectedChat],
  );

  return (
    <div className="relative h-screen overflow-hidden bg-[radial-gradient(circle_at_18%_20%,rgba(180,157,255,0.55),transparent_26%),radial-gradient(circle_at_82%_18%,rgba(123,161,255,0.3),transparent_24%),radial-gradient(circle_at_84%_84%,rgba(247,174,214,0.24),transparent_28%),linear-gradient(135deg,#667aa8_0%,#8f9ec4_42%,#6b78ab_100%)] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,rgba(240,196,255,0.22),transparent_28%),radial-gradient(circle_at_15%_85%,rgba(255,255,255,0.18),transparent_26%)] opacity-80" />
      <div className="absolute left-[-8%] top-[14%] h-[38rem] w-[38rem] rounded-full bg-white/10 blur-[120px]" />
      <div className="absolute right-[-12%] top-[42%] h-[34rem] w-[34rem] rounded-full bg-[#9a7bf4]/20 blur-[120px]" />
      <div className="absolute inset-x-0 bottom-0 h-[34%] bg-[linear-gradient(180deg,transparent,rgba(42,30,67,0.28))]" />

      <div className="relative mx-auto flex h-full max-w-[1460px] flex-col px-6 py-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex h-full min-h-0 overflow-hidden rounded-[30px] border border-white/18 bg-[rgba(103,117,158,0.22)] shadow-[0_30px_100px_rgba(18,24,44,0.26)] backdrop-blur-[22px]"
        >
          <aside className="flex w-[250px] shrink-0 flex-col border-r border-white/10 px-5 py-5">
            <div className="flex items-center gap-3 text-[20px] font-semibold tracking-[-0.02em]">
              <div className="grid h-8 w-8 place-items-center rounded-[12px] bg-white/14">
                <Circle size={14} fill="white" className="opacity-90" />
              </div>
              Cotton
            </div>

            <div className="mt-10 flex flex-col gap-5 text-[15px] text-white/86">
              {[
                ["Chats", "8", true],
                ["Calls", "", false],
                ["Contacts", "", false],
                ["Notifications", "", false],
                ["Settings", "", false],
              ].map(([label, count, active]) => (
                <div
                  key={String(label)}
                  className={`flex items-center justify-between rounded-[18px] px-4 py-3 ${
                    active ? "bg-white/12 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]" : "text-white/72"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className="grid h-7 w-7 place-items-center rounded-full border border-white/10 bg-white/8">
                      {label === "Chats" ? <Bell size={15} /> : label === "Calls" ? <Phone size={15} /> : label === "Contacts" ? <UserPlus size={15} /> : label === "Notifications" ? <Bell size={15} /> : <Settings2 size={15} />}
                    </span>
                    {label}
                  </span>
                  {count ? <span className="rounded-full bg-[#7d95ff] px-2 py-0.5 text-[12px] font-semibold">{count}</span> : null}
                </div>
              ))}
            </div>

            <div className="mt-auto rounded-[22px] bg-white/8 p-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-[linear-gradient(135deg,#f6d1a9,#3f6fb3)]" />
                <div>
                  <div className="text-[14px] font-medium">Alexander</div>
                  <div className="flex items-center gap-2 text-[12px] text-emerald-200/90">
                    <span className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,0.8)]" />
                    Online
                  </div>
                </div>
                <ChevronDown size={14} className="ml-auto text-white/72" />
              </div>
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-white/8 px-3 py-2 text-white/80">
                <span>☼</span><span>◔</span><span>✈</span>
              </div>
            </div>
          </aside>

          <section className="flex min-w-0 flex-1 flex-col border-r border-white/10">
            <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
              <div className="flex h-12 flex-1 items-center gap-3 rounded-[18px] border border-white/10 bg-white/8 px-4 text-white/75">
                <Search size={18} />
                <span className="text-[15px]">Search</span>
                <span className="ml-auto rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-medium">⌘K</span>
              </div>
              <button className="grid h-12 w-12 place-items-center rounded-[18px] bg-[#7388f7]/80 text-white shadow-[0_8px_24px_rgba(82,109,235,0.35)]">
                <span className="text-xl leading-none">✎</span>
              </button>
            </div>

            <div className="flex gap-5 px-5 pt-4 text-[14px] text-white/66">
              {["All", "Unread", "Favorites", "Groups"].map((tab, index) => (
                <button
                  key={tab}
                  className={`rounded-full px-4 py-2 ${index === 0 ? "bg-[#7d93ff] text-white shadow-[0_10px_25px_rgba(93,118,240,0.3)]" : ""}`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-hidden px-5 py-4">
              <div className="h-full overflow-auto rounded-[26px] border border-white/10 bg-white/6">
                {chats.map((chat) => {
                  const active = chat.title === selected.title;
                  return (
                    <button
                      key={chat.title}
                      onClick={() => setSelectedChat(chat.title)}
                      className={`flex w-full items-center gap-4 border-b border-white/8 px-4 py-4 text-left transition ${
                        active ? "bg-white/12" : "hover:bg-white/6"
                      }`}
                    >
                      <div className="h-12 w-12 shrink-0 rounded-[16px] shadow-[0_12px_30px_rgba(18,20,40,0.22)]" style={{ background: chat.accent }} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <div className="truncate text-[16px] font-medium">{chat.title}</div>
                          {chat.unread ? <span className="grid h-6 min-w-6 place-items-center rounded-full bg-[#5f7dff] px-1 text-[12px] font-semibold">{chat.unread}</span> : null}
                        </div>
                        <div className="truncate text-[13px] text-white/70">{chat.subtitle}</div>
                      </div>
                      <div className="text-[12px] text-white/54">{chat.time}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="flex min-w-0 flex-[1.18] flex-col border-r border-white/10">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-[16px]" style={{ background: selected.accent }} />
                <div>
                  <div className="flex items-center gap-2 text-[18px] font-medium">
                    Product Team <Star size={15} className="fill-[#ffd56b] text-[#ffd56b]" />
                  </div>
                  <div className="text-[13px] text-white/68">8 members</div>
                </div>
              </div>
              <div className="flex items-center gap-5 text-white/82">
                <Phone size={18} />
                <Video size={19} />
                <Search size={18} />
                <MoreVertical size={18} />
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col px-6 py-4">
              <div className="mx-auto mb-6 rounded-full bg-white/10 px-4 py-1.5 text-[13px] text-white/80">Today</div>

              <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto pr-2">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-full bg-[url('https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&q=80')] bg-cover bg-center ring-2 ring-white/25" />
                  <div className="max-w-[420px] rounded-[24px] border border-white/12 bg-white/10 px-5 py-4 text-[15px] leading-7 text-white/90">
                    <div className="mb-1 text-[12px] text-white/60">Diana Collins</div>
                    Hey team! 👋 <br />Can we review the new dashboard before the client call?
                    <div className="mt-2 text-right text-[12px] text-white/55">09:28</div>
                  </div>
                </div>

                <div className="ml-auto max-w-[460px] rounded-[24px] border border-white/12 bg-[#6783d7]/70 px-5 py-4 text-[15px] leading-7 text-white shadow-[0_16px_40px_rgba(50,72,145,0.2)]">
                  Sure thing! Let me share the latest version.
                  <div className="mt-2 text-right text-[12px] text-white/70">09:31 ✓✓</div>
                </div>

                <div className="ml-auto max-w-[430px] rounded-[22px] border border-white/12 bg-[#5c77db]/72 px-4 py-4 text-white shadow-[0_16px_40px_rgba(50,72,145,0.2)]">
                  <div className="flex items-center gap-3">
                    <div className="grid h-12 w-12 place-items-center rounded-[14px] bg-white/12 text-[24px]">▣</div>
                    <div>
                      <div className="text-[15px] font-medium">dashboard_v3.fig</div>
                      <div className="text-[13px] text-white/70">24.6 MB</div>
                    </div>
                  </div>
                  <div className="mt-2 text-right text-[12px] text-white/70">09:31 ✓✓</div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-full bg-[url('https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=80')] bg-cover bg-center ring-2 ring-white/25" />
                  <div className="max-w-[390px] rounded-[24px] border border-white/12 bg-white/10 px-5 py-4 text-[15px] leading-7 text-white/90">
                    <div className="mb-1 text-[12px] text-white/60">Kevin Lee</div>
                    Looks amazing! 🔥 <br />I love the new glass effect.
                    <div className="mt-2 text-right text-[12px] text-white/55">09:32</div>
                  </div>
                </div>

                <div className="ml-auto max-w-[370px] rounded-[24px] border border-white/12 bg-[#6783d7]/70 px-5 py-4 text-[15px] leading-7 text-white">
                  Thanks! The feedback from you guys really helped.
                  <div className="mt-2 text-right text-[12px] text-white/70">09:33 ✓✓</div>
                </div>
              </div>

              <div className="mt-6 rounded-[24px] border border-white/12 bg-white/8 px-4 py-4">
                <div className="flex items-center gap-4 text-white/76">
                  <span className="text-[20px]">📎</span>
                  <div className="flex-1 text-[15px] text-white/45">Write a message...</div>
                  <span>☺</span>
                  <Mic size={18} />
                </div>
              </div>
            </div>
          </section>

          <aside className="flex w-[314px] shrink-0 flex-col px-4 py-4">
            <div className="flex-1 rounded-[26px] border border-white/10 bg-white/7 p-4">
              <div className="mx-auto mt-2 grid h-20 w-20 place-items-center rounded-[28px] bg-[linear-gradient(135deg,#8894ff,#f09fc8,#f5e36e)] text-4xl shadow-[0_18px_42px_rgba(29,34,56,0.26)]">
                ✺
              </div>
              <div className="mt-5 text-center text-[18px] font-medium">Product Team</div>
              <div className="text-center text-[13px] text-white/66">8 members</div>

              <div className="mt-5 grid grid-cols-4 gap-2">
                {[
                  [Phone, "Call"],
                  [Video, "Video"],
                  [UserPlus, "Add"],
                  [Search, "Search"],
                ].map(([Icon, label]) => (
                  <button key={label as string} className="flex flex-col items-center gap-2 rounded-[18px] border border-white/10 bg-white/8 px-2 py-3 text-[12px] text-white/82">
                    <Icon size={18} />
                    {label as string}
                  </button>
                ))}
              </div>

              <div className="mt-4 rounded-[22px] border border-white/10 bg-white/7 p-4">
                <div className="flex items-center justify-between">
                  <div className="text-[14px] font-medium">Media</div>
                  <div className="text-[13px] text-white/60">Show all</div>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {media.map((item) => (
                    <div
                      key={item.label}
                      className="aspect-square rounded-[12px] bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.7),transparent_28%),linear-gradient(135deg,hsl(var(--hue)_70%_76%),hsl(calc(var(--hue) + 35)_65%_60%))]"
                      style={{ ["--hue" as never]: item.hue } as CSSProperties}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-4 space-y-2 rounded-[22px] border border-white/10 bg-white/7 p-4 text-[14px]">
                {[
                  ["Files", "24", Files],
                  ["Links", "12", Link2],
                  ["Pinned", "9", Star],
                  ["Notifications", "", Bell],
                ].map(([label, count, Icon]) => (
                  <div key={String(label)} className="flex items-center gap-3 rounded-[16px] px-1 py-2 text-white/82">
                    <Icon size={16} />
                    <span className="flex-1">{label as string}</span>
                    {label === "Notifications" ? (
                      <span className="h-6 w-11 rounded-full bg-[#728ef8] p-0.5"><span className="block h-5 w-5 rounded-full bg-white translate-x-5" /></span>
                    ) : (
                      <span className="text-white/64">{count as string}</span>
                    )}
                    {label !== "Notifications" ? <span className="text-white/44">›</span> : null}
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-[22px] border border-white/10 bg-white/7 px-4 py-4">
                <div className="flex items-center justify-between text-[14px]">
                  <span>Members</span>
                  <span className="text-white/62">8 ›</span>
                </div>
              </div>
            </div>
          </aside>
        </motion.div>
      </div>
    </div>
  );
}
