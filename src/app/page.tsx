import { Hero } from "@/components/sections/Hero";
import { Work } from "@/components/sections/Work";
import { Lab } from "@/components/sections/Lab";
import { Experience } from "@/components/sections/Experience";
import { About } from "@/components/sections/About";
import { Writing } from "@/components/sections/Writing";
import { Contact } from "@/components/sections/Contact";
import { SectionWatch } from "@/components/SectionWatch";
import { JsonLd, person } from "@/lib/jsonld";
import { PrintOnArrival } from "@/components/PrintButton";
import { profile } from "@/content/profile";

export default function Home() {
  return (
    <>
      <JsonLd data={{ "@type": "ProfilePage", url: profile.siteUrl, mainEntity: person() }} />
      <Hero />
      <Work />
      <Lab />
      <Experience />
      <About />
      <Writing />
      <Contact />
      <SectionWatch />
      <PrintOnArrival />
    </>
  );
}
