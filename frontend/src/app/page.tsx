import React from 'react';
import LandingContinueBar from '../components/landing/LandingContinueBar';
import LandingHero from '../components/landing/LandingHero';
import LandingBentoFeatures from '../components/landing/LandingBentoFeatures';
import LandingRoadmapSection from '../components/landing/LandingRoadmapSection';
import LandingCoursesSection from '../components/landing/LandingCoursesSection';
import LandingJourneySteps from '../components/landing/LandingJourneySteps';
import LandingInterviewSpotlight from '../components/landing/LandingInterviewSpotlight';
import LandingQaPulse from '../components/landing/LandingQaPulse';
import LandingFaqAndCta from '../components/landing/LandingFaqAndCta';
import { getLandingOverviewServer } from '../lib/server/landing-server';
import { buildPageMetadata, getSiteUrl } from '../lib/seo';

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: 'تکا | اکوسیستم آموزش تا استخدام برنامه‌نویسی وب',
  description:
    'کد بزن، بازخورد منتور بگیر و آماده مصاحبه شو. پلتفرم جامع تکا شامل سندباکس زنده داخل مرورگر، تمرین‌های ۴ سطحی، آزمون تحلیلی، نقشه راه شخصی‌سازی‌شده، پرسش و پاسخ یکپارچه و بانک مصاحبه ۴ فازی.',
  path: '/',
  keywords: [
    'آموزش برنامه‌نویسی',
    'تکا',
    'TECHA',
    'نقشه راه فرانت‌اند',
    'بانک سوالات مصاحبه',
    'آموزش React',
    'آموزش TypeScript',
    'آزمون تعیین سطح برنامه‌نویسی',
  ],
});

function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export default async function HomePage() {
  const overview = await getLandingOverviewServer();
  const siteUrl = getSiteUrl();

  const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'TECHA',
    alternateName: 'اکوسیستم آموزش تا استخدام تکا',
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl}/docs?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  const orgJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: 'TECHA - اکوسیستم آموزش تا استخدام برنامه‌نویسی تکا',
    url: siteUrl,
    description:
      'اکوسیستم آموزش برنامه‌نویسی وب از اولین خط کد تا قبولی در مصاحبه فنی همراه با سندباکس زنده، تمرین‌های منتورمحور و بانک مصاحبه ۴ فازی.',
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#03140d] text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgJsonLd) }}
      />

      {/* Section 0: Auth-Only Quick Resume Bar */}
      <LandingContinueBar />

      {/* Section 1: Cinematic Astronaut Hero + Floating Glass HUD + Smart Threshold Trust Strip */}
      <LandingHero
        stats={overview.stats}
        flagshipRoadmap={overview.flagshipRoadmap}
      />

      {/* Section 2: Asymmetric 12-Col Bento Grid (with Isolated Live Mini-Sandbox) */}
      <LandingBentoFeatures />

      {/* Section 3: Flagship Roadmap & Placement Showcase */}
      <LandingRoadmapSection flagshipRoadmap={overview.flagshipRoadmap} />

      {/* Section 4: Featured Courses (reusing CoursesProgressGrid for full progress parity) */}
      <LandingCoursesSection
        courses={overview.featuredCourses}
        totalCoursesCount={overview.stats.coursesCount}
      />

      {/* Section 5: 4-Step Learn-to-Get-Hired Journey */}
      <LandingJourneySteps />

      {/* Section 6: 4-Phase Technical Interview Bank Spotlight */}
      <LandingInterviewSpotlight sampleQuestions={overview.sampleInterviewQuestions} />

      {/* Section 7: Live Q&A Pulse */}
      <LandingQaPulse items={overview.recentSolvedQa} />

      {/* Section 8: Accessible FAQ Accordion + Final CTA Band */}
      <LandingFaqAndCta flagshipRoadmap={overview.flagshipRoadmap} />
    </div>
  );
}
