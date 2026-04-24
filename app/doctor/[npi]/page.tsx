import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getDoctorSummary } from "@/lib/db";
import { getDoctorByNPI } from "@/lib/cms";
import { calculateScore } from "@/lib/score";
import type { DoctorSummary } from "@/lib/aggregate";
import { shortSpecialty } from "@/lib/aggregate";
import ProfileTopBar from "@/components/ProfileTopBar";
import ProfileHero from "@/components/ProfileHero";
import ProfileDetails from "@/components/ProfileDetails";

// Node runtime required for better-sqlite3 (not supported on Edge).
// Will swap to edge runtime when we move to Turso (libSQL supports edge).
export const runtime = "nodejs";
export const revalidate = 3600;

interface Props {
  params: { npi: string };
}

async function loadDoctor(npi: string) {
  if (!/^\d{10}$/.test(npi)) return null;

  // Primary: our Turso database
  const summary = await getDoctorSummary(npi);

  if (summary) {
    const doctorSummary: DoctorSummary = {
      npi: summary.npi,
      firstName: summary.firstName,
      lastName: summary.lastName,
      specialty: summary.specialty,
      specialtyShort: summary.specialtyShort,
      city: summary.city,
      state: summary.state,
      programYear: summary.programYear,
      totalPayments: summary.totalPayments,
      paymentCount: summary.paymentCount,
      uniqueCompanies: summary.uniqueCompanies,
      largestSinglePayment: summary.largestSinglePayment,
      byNature: summary.byNature,
      byCompany: summary.byCompany,
      byProduct: summary.byProduct,
    };
    return { summary: doctorSummary, score: calculateScore(doctorSummary) };
  }

  // Fallback: NPI Registry lookup for doctors with no CMS payments
  const profile = await getDoctorByNPI(npi).catch(() => null);
  if (!profile) return null;

  const emptySummary: DoctorSummary = {
    npi: profile.npi,
    firstName: profile.firstName,
    lastName: profile.lastName,
    specialty: profile.specialty,
    specialtyShort: shortSpecialty(profile.specialty),
    city: profile.city,
    state: profile.state,
    programYear: "",
    totalPayments: 0,
    paymentCount: 0,
    uniqueCompanies: 0,
    largestSinglePayment: 0,
    byNature: [],
    byCompany: [],
    byProduct: [],
  };

  return { summary: emptySummary, score: calculateScore(emptySummary) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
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
