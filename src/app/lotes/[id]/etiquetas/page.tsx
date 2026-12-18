import { Suspense } from "react";
import { Etiquetas } from "./Etiquetas";

export default function Page() {
  return (
    <Suspense>
      <Etiquetas />
    </Suspense>
  );
}
