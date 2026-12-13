import Hero from '@/components/home/Hero';
import StatsStrip from '@/components/home/StatsStrip';
import DayWithPia from '@/components/home/DayWithPia';
import Journey from '@/components/home/Journey';
import LiveDemo from '@/components/home/LiveDemo';
import SetupSteps from '@/components/home/SetupSteps';
import Industries from '@/components/home/Industries';
import Pricing from '@/components/home/Pricing';
import PiaAtWork from '@/components/home/PiaAtWork';
import CtaBand from '@/components/home/CtaBand';
import ContactSection from '@/components/home/ContactSection';
import Footer from '@/components/home/Footer';

export default function HomePage() {
  return (
    <main style={{ width: '100%', background: '#FFF8EE' }}>
      <Hero />
      <StatsStrip />
      <DayWithPia />
      <Journey />
      <LiveDemo />
      <SetupSteps />
      <Industries />
      <Pricing />
      <PiaAtWork />
      <CtaBand />
      <ContactSection />
      <Footer />
    </main>
  );
}
