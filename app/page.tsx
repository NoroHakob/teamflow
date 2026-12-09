import { Header } from "@/components/landing/header";
import { HeroSection } from "@/components/landing/hero-section";

export default function Home() {
  return (
    <main className="flex-1">
      <Header />
      <HeroSection />
    </main>
  );
}
