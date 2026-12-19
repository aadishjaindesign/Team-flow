"use client";

import { useSearchParams } from "next/navigation";

import { Profile } from "@/features/team/profile";
import { TeamList } from "@/features/team/team-list";
export default function TeamPage() {
  const params = useSearchParams();
  const member = params.get("member");
  return member ? <Profile id={member} /> : <TeamList />;
}
