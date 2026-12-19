import ScheduleDashboard from "@/components/ScheduleDashboard";
import OnboardingLanding from "@/components/OnboardingLanding";
import { authOptions } from "@/auth";
import { getServerSession } from "next-auth";

export default async function Home() {
  const session = await getServerSession(authOptions);
  return session?.user ? <ScheduleDashboard /> : <OnboardingLanding />;
}
