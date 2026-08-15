import { redirect } from "next/navigation";

// The portal entry point is the sign-in screen. Once authenticated the user
// is routed on to /portal (a real dashboard shell is future work — the
// authenticated screens depend on gateway routes not yet built).
export default function Home() {
  redirect("/login");
}
