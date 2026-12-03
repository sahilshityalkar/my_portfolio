import { LabPage, labMetadata } from "@/components/lab/LabPage";
import Build from "./Build";
import { meta } from "./meta";

export const metadata = labMetadata(meta);

export default function Page() {
  return (
    <LabPage meta={meta}>
      <Build />
    </LabPage>
  );
}
