import { Suspense } from "react";
import { PrintRx } from "./PrintRx";

// T-055: printable e-prescription. The id comes from the URL at request time.
async function Inner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PrintRx id={id} />;
}

export default function PrintRxPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense><Inner params={params} /></Suspense>;
}
