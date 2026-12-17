import { PageTitle } from "@/components/ui";
import { KinematicsLab } from "@/components/suspension/KinematicsLab";

export const metadata = { title: "Suspension kinematics (3D)" };

export default function SuspensionKinematicsPage() {
  return (
    <>
      <PageTitle sub="Front double wishbone and rear multi-link. Drag to orbit, scroll to zoom, right-drag to pan. Click a joint to edit it.">
        Suspension kinematics
      </PageTitle>
      <KinematicsLab />
    </>
  );
}
