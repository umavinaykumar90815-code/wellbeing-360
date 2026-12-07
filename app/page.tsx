import { redirect } from "next/navigation";
import { Role } from "@/app/generated/prisma/client";
import { getCurrentUser } from "@/lib/auth";

export default async function HomePage() {
  const user = await getCurrentUser();

  if (!user || !user.active) {
    redirect("/login");
  }

  switch (user.role) {
    case Role.STUDENT:
      redirect("/student");
    case Role.OPERATOR:
      redirect("/operator");
    case Role.REVIEWER:
      redirect("/reviewer");
    case Role.ADMIN:
      redirect("/admin");
  }
}
