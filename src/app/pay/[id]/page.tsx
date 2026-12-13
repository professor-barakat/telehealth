import { Suspense } from "react";
import { DemoCheckout } from "./DemoCheckout";

async function Inner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DemoCheckout id={id} />;
}

export default function PayPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense><Inner params={params} /></Suspense>;
}
