"use client";
import { useEffect, useState } from "react";
import { Landing } from "@/components/home/Landing";
import { Dash } from "@/components/home/Dash";
import { useAccount } from "@/lib/account";
import { useReveal } from "@/lib/useReveal";

/**
 * Home is two pages. A visitor gets the landing page; someone signed in gets their own home. Which one is known before the first
 * paint (the hint in <head>), so nobody sees the wrong one flash by.
 */
export default function Home() {
  const { account, loaded } = useAccount();
  const [hint, setHint] = useState<boolean | null>(null);
  useEffect(() => { setHint(document.documentElement.dataset.in === "1"); }, []);
  const signed = loaded ? !!account : hint === true;
  useReveal();
  return signed ? <Dash /> : <div className="only-out"><Landing /></div>;
}
