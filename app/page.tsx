import PowerCoreStage from "@/components/PowerCore/PowerCoreStage";
import { homeJsonLd, JsonLd } from "@/lib/seo";

// Homepage: the interactive Power Core model (public/models/power_core.glb).
export default function Home() {
  return (
    <>
      <JsonLd data={homeJsonLd()} />
      <PowerCoreStage />
    </>
  );
}
