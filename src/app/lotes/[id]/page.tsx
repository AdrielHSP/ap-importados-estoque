import { Suspense } from "react";
import { DetalheLote } from "./DetalheLote";

export default function Page() {
  return (
    <Suspense>
      <DetalheLote />
    </Suspense>
  );
}
