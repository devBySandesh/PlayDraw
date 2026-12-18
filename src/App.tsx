import { FormEvent, useEffect, useState } from 'react';
import { ArrowDownRight, ArrowRight, CheckCircle2, Menu, X } from 'lucide-react';
import { DiagramType, PhysicsSandbox } from './components/PhysicsSandbox';
import { InclinedPlaneWorkspace } from './components/InclinedPlaneWorkspace';
import { ResilientImage } from './components/ResilientImage';

type UserRole = 'Student' | 'Physics Educator' | 'School / Coaching';

export default function App() {
  const [view, setView] = useState<'landing' | 'workspace'>(() =>
    typeof window !== 'undefined' && window.location.pathname === '/workspace'
      ? 'workspace'
      : 'landing'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedDiagram, setSelectedDiagram] = useState<DiagramType>('incline');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Student');
  const [topic, setTopic] = useState('Inclined Plane & Friction');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      setView(window.location.pathname === '/workspace' ? 'workspace' : 'landing');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openWorkspace = () => {
    setMobileMenuOpen(false);
    if (window.location.pathname !== '/workspace') {
      window.history.pushState({}, '', '/workspace');
    }
    setView('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const backToLanding = () => {
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openDiagramInSandbox = (diagram: DiagramType) => {
    setSelectedDiagram(diagram);
    scrollToSection('sandbox');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setErrorMsg('');
    setSubmitted(true);
  };

  if (view === 'workspace') {
    return <InclinedPlaneWorkspace onBackToLanding={backToLanding} />;
  }

  return (
    <div id="top" className="min-h-screen text-[#1B2A36]">
      {/* Top Bar: Compact 56px on mobile (< 15% viewport), clean 3 zones on desktop */}
      <header className="sticky top-0 z-40 border-b border-[#DCD4C6] bg-[#F6F2E9]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:gap-8 sm:px-6 sm:py-3.5">
          {/* Zone 1: Single-element brand wordmark */}
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#1B2A36] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35664C]"
          >
            KalaKriti
          </a>

          {/* Zone 2: Desktop single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4F5B66]" aria-label="Primary">
            <a
              href="#learning-loop"
              className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#1B2A36] hover:underline underline-offset-4"
            >
              Learning Loop
            </a>
            <a
              href="#sandbox"
              className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#1B2A36] hover:underline underline-offset-4"
            >
              Live Sandbox
            </a>
            <a
              href="#topics"
              className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#1B2A36] hover:underline underline-offset-4"
            >
              Physics Topics
            </a>
            <a
              href="#early-access"
              className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#1B2A36] hover:underline underline-offset-4"
            >
              Early Access
            </a>
          </nav>

          {/* Zone 3: Primary CTA + Mobile drawer trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openWorkspace}
              className="min-h-[40px] whitespace-nowrap shrink-0 rounded-lg bg-[#35664C] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#2B543E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35664C] sm:px-4"
            >
              Try Diagram Lab
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#DCD4C6] bg-[#FBF9F4] text-[#1B2A36] transition-colors hover:border-[#639376] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen ? (
          <nav
            id="mobile-nav-drawer"
            className="border-t border-[#DCD4C6] bg-[#FBF9F4] px-4 py-3 md:hidden"
            aria-label="Mobile Navigation"
          >
            <div className="flex flex-col divide-y divide-[#EAE3D5]">
              {[
                { id: 'learning-loop', label: 'Learning Loop' },
                { id: 'sandbox', label: 'Live Sandbox' },
                { id: 'topics', label: 'Physics Topics' },
                { id: 'early-access', label: 'Early Access' },
              ].map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => scrollToSection(link.id)}
                  className="flex min-h-[48px] w-full items-center justify-between py-2 text-left text-sm font-medium text-[#1B2A36] transition-colors hover:text-[#35664C]"
                >
                  <span>{link.label}</span>
                  <ArrowRight className="h-4 w-4 text-[#6C7680]" aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                onClick={openWorkspace}
                className="flex min-h-[48px] w-full items-center justify-between py-2 text-left text-sm font-semibold text-[#35664C]"
              >
                <span>Open Inclined-Plane Lab</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </nav>
        ) : null}
      </header>

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pt-7 pb-10 sm:px-6 sm:pt-12 sm:pb-14 lg:pt-16 lg:pb-18">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Left Proposition */}
            <div className="flex flex-col justify-center lg:col-span-6">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium text-[#8C4E2C] sm:mb-4">
                <span>Visual Physics Platform</span>
                <span aria-hidden="true">·</span>
                <span>English, मराठी &amp; हिंदी</span>
              </div>

              <h1
                className="font-display font-bold tracking-tight text-[#1B2A36]"
                style={{
                  fontSize: 'clamp(2.1rem, 4.1vw, 3.6rem)',
                  lineHeight: 1.08,
                  textWrap: 'balance',
                }}
              >
                Hand-drawn physics diagrams, brought to life.
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#4F5B66] sm:mt-5 sm:text-[17px]">
                Snap a photo of any handwritten physics sketch. KalaKriti parses your variables, turns it into a live interactive simulation, and checks your conceptual understanding in your own language.
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5">
                <button
                  type="button"
                  onClick={openWorkspace}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#35664C] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#2B543E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35664C] sm:min-h-[44px] sm:w-auto"
                >
                  <span>Open Inclined-Plane Lab</span>
                  <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <a
                  href="#sandbox"
                  className="inline-flex min-h-[44px] items-center justify-center text-sm font-medium text-[#1B2A36] underline decoration-[#C88055] underline-offset-4 transition-colors duration-150 hover:text-[#8C4E2C] sm:justify-start"
                >
                  Preview interactive sandbox
                </a>
              </div>
            </div>

            {/* Right Dominant Focal Visual */}
            <div className="lg:col-span-6">
              <div className="aspect-[4/3] h-full overflow-hidden rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4] shadow-sm lg:aspect-auto lg:min-h-[420px]">
                <ResilientImage
                  src="/src/assets/images/hero_kalakriti_studio_1797594895343.jpg"
                  alt="An open dot-grid physics notebook showing a hand-drawn inclined plane diagram next to a tablet displaying the live interactive simulation"
                  fallbackTitle="Sketch to Interactive Simulation"
                  fallbackSubtitle="Notebook free-body diagrams converted into adjustable live physics models."
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* MVP Diagram Types Strip: Now directly switches the sandbox model */}
          <div className="mt-8 grid grid-cols-1 gap-3 sm:mt-12 sm:grid-cols-3 sm:gap-4">
            <button
              type="button"
              onClick={() => openDiagramInSandbox('incline')}
              className="flex min-h-[68px] flex-col justify-center rounded-xl border border-[#DCD4C6] bg-[#FBF9F4] px-4 py-3.5 text-left transition-colors duration-150 hover:border-[#639376] sm:px-5 sm:py-4"
            >
              <p className="font-display text-base font-bold text-[#1B2A36]">Inclined plane</p>
              <p className="mt-1 font-mono text-xs font-medium text-[#35664C]">
                angle · mass · kinetic friction
              </p>
            </button>

            <button
              type="button"
              onClick={() => openDiagramInSandbox('pendulum')}
              className="flex min-h-[68px] flex-col justify-center rounded-xl border border-[#DCD4C6] bg-[#FBF9F4] px-4 py-3.5 text-left transition-colors duration-150 hover:border-[#639376] sm:px-5 sm:py-4"
            >
              <p className="font-display text-base font-bold text-[#1B2A36]">Simple pendulum</p>
              <p className="mt-1 font-mono text-xs font-medium text-[#35664C]">
                length · angle · mass
              </p>
            </button>

            <button
              type="button"
              onClick={() => openDiagramInSandbox('projectile')}
              className="flex min-h-[68px] flex-col justify-center rounded-xl border border-[#DCD4C6] bg-[#FBF9F4] px-4 py-3.5 text-left transition-colors duration-150 hover:border-[#639376] sm:px-5 sm:py-4"
            >
              <p className="font-display text-base font-bold text-[#1B2A36]">Projectile motion</p>
              <p className="mt-1 font-mono text-xs font-medium text-[#35664C]">
                velocity · angle · height
              </p>
            </button>
          </div>
        </section>

        {/* Section 1: The Complete Learning Loop */}
        <section id="learning-loop" className="scroll-mt-16 mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#8C4E2C]">One Complete Learning Loop</p>
            <h2
              className="mt-2 font-display text-2xl font-bold tracking-tight text-[#1B2A36] sm:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              AI interprets and assesses. Deterministic physics simulates.
            </h2>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-3 sm:mt-10 sm:grid-cols-2 lg:grid-cols-5">
            {/* Step 01 */}
            <article className="flex flex-col justify-between rounded-xl border border-[#DCD4C6] bg-[#FBF9F4] p-4 sm:p-5">
              <div>
                <p className="font-mono text-xs font-medium text-[#8C4E2C]">01 · INPUT</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#1B2A36] sm:mt-2">
                  Notebook photo
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4F5B66] sm:mt-2">
                  Snap a handwritten diagram. Choose English, मराठी or हिंदी.
                </p>
              </div>
              <p className="mt-4 font-mono text-xs text-[#6C7680] sm:mt-5">Camera or upload</p>
            </article>

            {/* Step 02 */}
            <article className="flex flex-col justify-between rounded-xl border border-[#C88055] bg-[#F4E1D2] p-4 sm:p-5">
              <div>
                <p className="font-mono text-xs font-medium text-[#8C4E2C]">02 · VISION PARSE</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#1B2A36] sm:mt-2">
                  Structured parse
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4F5B66] sm:mt-2">
                  Classifies the diagram, reads symbols and values, and explains in the student&apos;s language.
                </p>
              </div>
              <p className="mt-4 font-mono text-xs font-medium text-[#8C4E2C] sm:mt-5">
                Validated parameters
              </p>
            </article>

            {/* Step 03 */}
            <article className="flex flex-col justify-between rounded-xl border border-[#DCD4C6] bg-[#FBF9F4] p-4 sm:p-5">
              <div>
                <p className="font-mono text-xs font-medium text-[#8C4E2C]">03 · VERIFY</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#1B2A36] sm:mt-2">
                  Confirm values
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4F5B66] sm:mt-2">
                  Student edits the numbers directly. Missing values are flagged clearly before running.
                </p>
              </div>
              <p className="mt-4 font-mono text-xs font-medium text-[#8C4E2C] sm:mt-5">
                Instant validation
              </p>
            </article>

            {/* Step 04 */}
            <article className="flex flex-col justify-between rounded-xl border border-[#639376] bg-[#E0EAE2] p-4 sm:p-5">
              <div>
                <p className="font-mono text-xs font-medium text-[#35664C]">04 · SANDBOX</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#1B2A36] sm:mt-2">
                  Live physics
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4F5B66] sm:mt-2">
                  Deterministic equations in motion. Sliders, play / pause, and live force vectors.
                </p>
              </div>
              <p className="mt-4 font-mono text-xs font-medium text-[#35664C] sm:mt-5">
                Real-time physics
              </p>
            </article>

            {/* Step 05 */}
            <article className="flex flex-col justify-between rounded-xl border border-[#C88055] bg-[#F4E1D2] p-4 sm:col-span-2 sm:p-5 lg:col-span-1">
              <div>
                <p className="font-mono text-xs font-medium text-[#8C4E2C]">05 · ASSESS</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#1B2A36] sm:mt-2">
                  Concept check
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4F5B66] sm:mt-2">
                  10 seconds of voice or text, judged on 3 criteria against the live simulation state.
                </p>
              </div>
              <p className="mt-4 font-mono text-xs font-medium text-[#8C4E2C] sm:mt-5">
                Guided retry support
              </p>
            </article>
          </div>

          {/* Dark Result Bar */}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-[#1B2A36] px-4 py-3.5 text-xs leading-relaxed text-[#F6F2E9] sm:mt-4 sm:gap-x-4 sm:px-6 sm:py-4 sm:text-sm">
            <span className="font-mono text-xs font-semibold text-[#E2AA7E]">06 · RESULT</span>
            <span className="font-semibold text-[#7BC49D]">Demonstrated</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="font-semibold text-[#E2AA7E]">Partially understood</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="font-semibold text-[#E2AA7E]">Misconception</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="text-slate-200">
              correction in the student&apos;s language + a concrete next step
            </span>
          </div>
        </section>

        {/* Section 2: Interactive Live Physics Sandbox */}
        <section id="sandbox" className="scroll-mt-16 mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:py-16">
          <div className="mb-6 flex flex-col justify-between gap-3 sm:mb-8 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#35664C]">Interactive Sandbox</p>
              <h2
                className="mt-2 font-display text-2xl font-bold tracking-tight text-[#1B2A36] sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                Try a converted physics diagram yourself.
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#4F5B66]">
              Tap or slide the Split Compare bar to watch the hand-drawn ink sketch convert into a live simulation, then adjust the variables below.
            </p>
          </div>

          <PhysicsSandbox diagram={selectedDiagram} onDiagramChange={setSelectedDiagram} />
        </section>

        {/* Section 3: Physics Domains Asymmetric Bento Grid */}
        <section id="topics" className="scroll-mt-16 mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:py-20">
          <div className="mb-7 max-w-2xl sm:mb-10">
            <p className="text-xs font-medium text-[#8C4E2C]">Curriculum Coverage</p>
            <h2
              className="mt-2 font-display text-2xl font-bold tracking-tight text-[#1B2A36] sm:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              Designed for conceptual clarity across core physics.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-3">
            {/* Wide Card 1: Mechanics */}
            <article className="overflow-hidden rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4] md:col-span-2">
              <div className="grid h-full grid-cols-1 sm:grid-cols-2">
                <div className="flex flex-col justify-between p-5 sm:p-7">
                  <div>
                    <p className="text-xs text-[#6C7680]">
                      Kinematics · Newton&apos;s Laws · Oscillations
                    </p>
                    <h3 className="mt-2 font-display text-xl font-semibold text-[#1B2A36]">
                      Mechanics &amp; Free-Body Diagrams
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#4F5B66]">
                      Turn textbook force diagrams into calibrated vector overlays. Inspect normal forces, static vs kinetic friction thresholds, and pendulum energy exchange.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openDiagramInSandbox('incline')}
                    className="mt-5 inline-flex min-h-[44px] items-center self-start text-xs font-semibold text-[#35664C] underline decoration-[#35664C]/40 underline-offset-4 hover:decoration-[#35664C]"
                  >
                    Test Mechanics Models →
                  </button>
                </div>
                <div className="aspect-[4/3] border-t border-[#DCD4C6] sm:aspect-auto sm:min-h-[220px] sm:border-t-0 sm:border-l">
                  <ResilientImage
                    src="/src/assets/images/feature_mechanics_sketch_1797594899749.jpg"
                    alt="Hand-drawn fountain pen diagram of a simple harmonic pendulum on grid paper"
                    fallbackTitle="Simple Harmonic Pendulum"
                    fallbackSubtitle="Hand-drawn ink arc & tension vectors."
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </article>

            {/* Card 2: Optics */}
            <article className="flex flex-col overflow-hidden rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4]">
              <div className="aspect-[4/3] border-b border-[#DCD4C6] sm:aspect-auto sm:h-48">
                <ResilientImage
                  src="/src/assets/images/feature_optics_prism_1797594898585.jpg"
                  alt="Precision glass prism refracting white light into a clean color spectrum on slate"
                  fallbackTitle="Optics & Refraction"
                  fallbackSubtitle="Snell's Law & prism dispersion models."
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
                <div>
                  <p className="text-xs text-[#6C7680]">Snell&apos;s Law · Lenses · Mirrors</p>
                  <h3 className="mt-2 font-display text-lg font-semibold text-[#1B2A36]">
                    Optics &amp; Ray Tracing
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4F5B66]">
                    Shift focal lengths, refractive indices, and incident angles to observe real vs virtual image formation.
                  </p>
                </div>
              </div>
            </article>

            {/* Card 3: Circuits SVG */}
            <article className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4]">
              <div className="flex h-44 items-center justify-center border-b border-[#DCD4C6] bg-[#13202B] p-5 sm:h-48 sm:p-6">
                <svg
                  viewBox="0 0 280 140"
                  className="h-full w-full max-w-[260px]"
                  role="img"
                  aria-label="Interactive RLC circuit schematic diagram"
                >
                  <rect x="24" y="24" width="232" height="92" rx="6" fill="none" stroke="#3E5263" strokeWidth="2" />
                  <rect x="14" y="54" width="20" height="32" fill="#13202B" />
                  <line x1="16" y1="62" x2="32" y2="62" stroke="#7BC49D" strokeWidth="2.5" />
                  <line x1="20" y1="70" x2="28" y2="70" stroke="#7BC49D" strokeWidth="2.5" />
                  <line x1="16" y1="78" x2="32" y2="78" stroke="#7BC49D" strokeWidth="2.5" />
                  <rect x="86" y="16" width="60" height="16" fill="#13202B" />
                  <polyline
                    points="88,24 95,16 104,32 113,16 122,32 131,16 138,24"
                    fill="none"
                    stroke="#E2AA7E"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  <rect x="246" y="56" width="20" height="28" fill="#13202B" />
                  <line x1="246" y1="64" x2="266" y2="64" stroke="#7BC49D" strokeWidth="2.5" />
                  <line x1="246" y1="76" x2="266" y2="76" stroke="#7BC49D" strokeWidth="2.5" />
                  <text x="113" y="48" textAnchor="middle" fill="#E2AA7E" fontSize="11.5" fontFamily="IBM Plex Mono, monospace">
                    R = 12Ω
                  </text>
                  <text x="225" y="74" textAnchor="end" fill="#98D6B4" fontSize="11.5" fontFamily="IBM Plex Mono, monospace">
                    C = 40μF
                  </text>
                  <text x="44" y="74" fill="#98D6B4" fontSize="11.5" fontFamily="IBM Plex Mono, monospace">
                    V = 12V
                  </text>
                </svg>
              </div>
              <div className="p-5 sm:p-6">
                <p className="text-xs text-[#6C7680]">Ohm&apos;s Law · Kirchhoff Loops</p>
                <h3 className="mt-2 font-display text-lg font-semibold text-[#1B2A36]">
                  Circuits &amp; Electromagnetism
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4F5B66]">
                  Vary resistance, voltage, and capacitance on sketched circuit loops to watch current distribution update.
                </p>
              </div>
            </article>

            {/* Wide Card 4: Multilingual & Concept Check Contrast */}
            <article className="flex flex-col justify-between rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4] p-5 sm:p-8 md:col-span-2">
              <div>
                <p className="text-xs text-[#6C7680]">Built for True Comprehension</p>
                <h3 className="mt-2 font-display text-xl font-semibold text-[#1B2A36] sm:text-2xl">
                  Learn in English, मराठी, or हिंदी—not just by memorizing formulas.
                </h3>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[#EAE3D5] pt-5 sm:mt-8 sm:grid-cols-2 sm:gap-6 sm:pt-6">
                <div className="rounded-xl border border-[#C88055] bg-[#F4E1D2]/55 p-4 sm:p-5">
                  <p className="text-xs font-semibold text-[#8C4E2C]">Static Textbook Problem</p>
                  <p className="mt-2 text-sm leading-relaxed text-[#4F5B66]">
                    Students look at a frozen diagram with symbols (θ, m, μ) and struggle to visualize how changing one value alters the system.
                  </p>
                </div>
                <div className="rounded-xl border border-[#639376] bg-[#E0EAE2]/70 p-4 sm:p-5">
                  <p className="text-xs font-semibold text-[#35664C]">KalaKriti Guided Loop</p>
                  <p className="mt-2 text-sm leading-relaxed text-[#1B2A36]">
                    Students test sliders themselves, explain what happened in 10 seconds, and get targeted feedback in their chosen language.
                  </p>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* Section 4: Early Access Lead Capture */}
        <section id="early-access" className="scroll-mt-16 mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:py-20">
          <div className="overflow-hidden rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4]">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="flex flex-col justify-center bg-[#1B2A36] p-6 text-[#F6F2E9] sm:p-10 lg:col-span-5">
                <p className="text-xs font-medium text-[#E2AA7E]">Early Access Program</p>
                <h2
                  className="mt-2.5 font-display text-2xl font-bold tracking-tight sm:mt-3 sm:text-3xl"
                  style={{ textWrap: 'balance' }}
                >
                  Bring interactive physics sketches to your study desk or classroom.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:mt-4">
                  We are onboarding students, tutors, and school physics departments ahead of our full photo-upload and concept-check launch.
                </p>
                <div className="mt-6 space-y-2 border-t border-[#2C3E4D] pt-5 text-xs text-slate-300 sm:mt-8 sm:pt-6">
                  <p>Supports English, मराठी &amp; हिंदी explanations</p>
                  <p>Free student sandbox access during early preview</p>
                </div>
              </div>

              <div className="p-6 sm:p-10 lg:col-span-7">
                {submitted ? (
                  <div className="flex h-full flex-col justify-center py-4 sm:py-6">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#E0EAE2] text-[#35664C]">
                      <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 font-display text-2xl font-semibold text-[#1B2A36]">
                      You&apos;re on the KalaKriti early access list.
                    </h3>
                    <p className="mt-2 max-w-md text-sm leading-relaxed text-[#4F5B66]">
                      Thank you, <span className="font-medium text-[#1B2A36]">{name}</span>. We&apos;ve noted your interest as a{' '}
                      <span className="font-medium text-[#1B2A36]">{role}</span> focusing on{' '}
                      <span className="font-medium text-[#1B2A36]">{topic}</span> and will reach out to{' '}
                      <span className="font-mono text-xs text-[#1B2A36]">{email}</span>.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setName('');
                        setEmail('');
                      }}
                      className="mt-6 inline-flex min-h-[44px] items-center self-start text-xs font-semibold text-[#35664C] underline underline-offset-4 hover:text-[#2B543E]"
                    >
                      Register another person
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} noValidate className="space-y-4 sm:space-y-5">
                    <div>
                      <h3 className="font-display text-xl font-semibold text-[#1B2A36]">
                        Request Early Access
                      </h3>
                      <p className="mt-1 text-sm text-[#4F5B66]">
                        Share your details to test notebook-photo uploads and voice concept checks first.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="waitlist-name" className="mb-1.5 block text-xs font-medium text-[#1B2A36]">
                          Full Name
                        </label>
                        <input
                          id="waitlist-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Aarav Sharma"
                          className="min-h-[44px] w-full rounded-lg border border-[#DCD4C6] bg-[#F6F2E9] px-3.5 py-2.5 text-sm text-[#1B2A36] placeholder:text-[#8E969E] focus:border-[#35664C] focus:bg-white focus:outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label htmlFor="waitlist-email" className="mb-1.5 block text-xs font-medium text-[#1B2A36]">
                          Email Address
                        </label>
                        <input
                          id="waitlist-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="aarav@university.edu"
                          className="min-h-[44px] w-full rounded-lg border border-[#DCD4C6] bg-[#F6F2E9] px-3.5 py-2.5 text-sm text-[#1B2A36] placeholder:text-[#8E969E] focus:border-[#35664C] focus:bg-white focus:outline-none"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <span className="mb-1.5 block text-xs font-medium text-[#1B2A36]">
                        I am joining as a
                      </span>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {(['Student', 'Physics Educator', 'School / Coaching'] as const).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setRole(r)}
                            className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                              role === r
                                ? 'border-[#35664C] bg-[#35664C] text-white'
                                : 'border-[#DCD4C6] bg-[#F6F2E9] text-[#4F5B66] hover:border-[#639376] hover:text-[#1B2A36]'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="waitlist-topic" className="mb-1.5 block text-xs font-medium text-[#1B2A36]">
                        Primary Physics Focus
                      </label>
                      <select
                        id="waitlist-topic"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        className="min-h-[44px] w-full rounded-lg border border-[#DCD4C6] bg-[#F6F2E9] px-3.5 py-2.5 text-sm text-[#1B2A36] focus:border-[#35664C] focus:bg-white focus:outline-none"
                      >
                        <option value="Inclined Plane & Friction">Inclined Plane &amp; Friction</option>
                        <option value="Simple Pendulum & Oscillations">Simple Pendulum &amp; Oscillations</option>
                        <option value="Projectile Motion">Projectile Motion</option>
                        <option value="All Physics Topics">All Physics Topics</option>
                      </select>
                    </div>

                    {errorMsg ? (
                      <p className="text-xs font-medium text-[#8C4E2C]" role="alert">
                        {errorMsg}
                      </p>
                    ) : null}

                    <button
                      type="submit"
                      className="inline-flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#35664C] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#2B543E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35664C] sm:min-h-[44px] sm:w-auto"
                    >
                      Join Early Access
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#DCD4C6] bg-[#FBF9F4]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-7 sm:flex-row sm:items-center sm:px-6 sm:py-8">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
            <a href="#top" className="font-display text-lg font-bold tracking-tight text-[#1B2A36]">
              KalaKriti
            </a>
            <span className="text-xs text-[#6C7680]">
              Visual physics learning from hand-drawn diagrams
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#4F5B66]">
            <a href="#learning-loop" className="inline-flex min-h-[40px] items-center hover:text-[#1B2A36]">
              Learning Loop
            </a>
            <a href="#sandbox" className="inline-flex min-h-[40px] items-center hover:text-[#1B2A36]">
              Live Sandbox
            </a>
            <a href="#topics" className="inline-flex min-h-[40px] items-center hover:text-[#1B2A36]">
              Topics
            </a>
            <span className="inline-flex min-h-[40px] items-center text-[#6C7680]">© 2026 KalaKriti</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
