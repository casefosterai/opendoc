import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPaymentsForNPI, getDoctorByNPI } from "@/lib/cms";
import { summarizeDoctor } from "@/lib/aggregate";
import { calculateScore, UNRATED_SCORE } from "@/lib/score";
import ProfileTopBar from "@/components/ProfileTopBar";
import ProfileHero from "@/components/ProfileHero";
import ProfileDetails from "@/components/ProfileDetails";

export const runtime = "edge";
export const revalidate = 3600;

interface Props {
  params: { npi: string };
}

async function loadDoctor(npi: string) {
  if (!/^\d{10}$/.test(npi)) return null;

  const [payments, profile] = await Promise.all([
    getPaymentsForNPI(npi).catch(() => []),
    getDoctorByNPI(npi).catch(() => null),
  ]);

  if (!profile && payments.length === 0) return null;

  const summary = summarizeDoctor(
    payments,
    profile
      ? {
          npi: profile.npi,
          firstName: profile.firstName,
          lastName: profile.lastName,
          specialty: profile.specialty,
          city: profile.city,
          state: profile.state,
        }
      : undefined
  );

  const score =
    payments.length === 0 && !profile ? UNRATED_SCORE : calculateScore(summary);

  return { summary, score };
}

// Static metadata — doesn't fetch, so the loading fallback can render immediately
// while the actual data is being pulled from CMS. The cold-cache CMS fetch can
// take 10-20s, and we don't want that to block the loading screen from appearing.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  // Validate NPI format; otherwise metadata returns the fallback
  if (!/^\d{10}$/.test(params.npi)) return { title: "Not found" };
  return {
    title: `Doctor #${params.npi}`,
    description: "Pharma payment record from CMS Open Payments.",
  };
}

export default async function DoctorPage({ params }: Props) {
  const data = await loadDoctor(params.npi);
  if (!data) notFound();
  return (
    <div className="min-h-[100dvh]">
      <ProfileTopBar />
      <ProfileHero summary={data.summary} score={data.score} />
      <ProfileDetails summary={data.summary} score={data.score} />
    </div>
  );
}
