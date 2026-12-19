"use client";

type MeetingApprovalSettingsProps = {
  id: string;
  isRequired: boolean;
  onRequiredChange: (required: boolean) => void;
  allowedParticipants: string;
  onAllowedParticipantsChange: (value: string) => void;
};

const MeetingApprovalSettings = ({
  id,
  isRequired,
  onRequiredChange,
  allowedParticipants,
  onAllowedParticipantsChange,
}: MeetingApprovalSettingsProps) => (
  <div className="space-y-3">
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-black/5 bg-white p-4">
      <span>
        <span className="block text-sm font-medium text-[#141414]">Require approval for unlisted attendees</span>
        <span className="mt-1 block text-xs text-zinc-500">
          {isRequired
            ? "People not on the list wait for you to admit them."
            : "People with the meeting link can join without waiting if guest access is enabled."}
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-label="Require host approval for unlisted attendees"
        aria-checked={isRequired}
        onClick={() => onRequiredChange(!isRequired)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
          isRequired ? "bg-[#141414]" : "bg-[#ECECE9]"
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute left-1 top-1 size-5 rounded-full bg-white transition-transform ${
            isRequired ? "translate-x-5" : ""
          }`}
        />
      </button>
    </div>
    {isRequired && (
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          People who can join without approval
        </label>
        <textarea
          id={id}
          rows={2}
          value={allowedParticipants}
          onChange={(event) => onAllowedParticipantsChange(event.target.value)}
          placeholder="Email addresses or Keycloak usernames, separated by commas"
          className="resize-y rounded-2xl border border-black/10 bg-white px-4 py-3 text-sm text-[#141414] outline-none placeholder:text-zinc-400 focus:border-black/40"
        />
      </div>
    )}
  </div>
);

export default MeetingApprovalSettings;
