"use client";

type GuestAccessToggleProps = {
  isEnabled: boolean;
  onChange: (enabled: boolean) => void;
};

const GuestAccessToggle = ({ isEnabled, onChange }: GuestAccessToggleProps) => (
  <div className="flex items-center justify-between gap-4 rounded-2xl border border-black/5 bg-white p-4">
    <span>
      <span className="block text-sm font-medium text-[#141414]">Allow guests to join</span>
      <span className="mt-1 block text-xs text-zinc-500">Anyone with the meeting link can join without signing in.</span>
    </span>
    <button
      type="button"
      role="switch"
      aria-label="Allow guests to join"
      aria-checked={isEnabled}
      onClick={() => onChange(!isEnabled)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
        isEnabled ? "bg-[#141414]" : "bg-[#ECECE9]"
      }`}
    >
      <span className={`absolute left-1 top-1 size-5 rounded-full bg-white transition-transform ${isEnabled ? "translate-x-5" : ""}`} />
    </button>
  </div>
);

export default GuestAccessToggle;
