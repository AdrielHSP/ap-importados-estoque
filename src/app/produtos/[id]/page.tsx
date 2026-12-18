import { Suspense } from "react";
import { DetalheProduto } from "./DetalheProduto";

export default function Page() {
  return (
    <Suspense>
      <DetalheProduto />
    </Suspense>
  );
}
