import { Suspense } from "react";
import Lab from "@/components/lab/Lab";

export const metadata = { title: "The Lab. Promis" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><Lab id={id} /></Suspense>;
}
