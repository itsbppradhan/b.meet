import { notFound, redirect } from "next/navigation";

export default function MeetingCodeRedirect({
  params,
}: {
  params: { meetingCode: string };
}) {
  if (!/^\d{9}$/.test(params.meetingCode)) notFound();
  redirect(`/meeting/${params.meetingCode}`);
}
