import { JalGuardConsole } from "@/components/JalGuardConsole";
import { getPlatformSnapshot } from "@/server/store/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { bundle, health } = await getPlatformSnapshot();
  return (
    <JalGuardConsole
      initialBundle={bundle}
      initialBackendMode={health.backendMode}
      initialDegradedReason={health.degradedReason}
    />
  );
}
