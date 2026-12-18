import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  ConfirmedParameters,
  ExtractionResponse,
  FieldSource,
  LanguageOption,
  PredictionChoice,
  SimulationOutcome,
  TeachBackResponse,
  WorkspaceScreen,
} from '../types/kalakriti';
import {
  SAMPLE_DIAGRAMS,
  SampleDiagramSpec,
  buildSampleDiagramSvg,
  sampleSpecToPngDataUrl,
} from '../utils/sampleDiagrams';
import {
  InclinedPlaneMatterCanvas,
  computeInclinedPlaneOutcome,
} from './InclinedPlaneMatterCanvas';

interface InclinedPlaneWorkspaceProps {
  onBackToLanding: () => void;
}

interface SpeechRecognitionResultEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const LANGUAGE_TO_SPEECH_LOCALE: Record<LanguageOption, string> = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Marathi: 'mr-IN',
};

const PREDICTION_OPTIONS: Array<{ id: PredictionChoice; label: string }> = [
  { id: 'slide', label: 'The block will slide down the slope' },
  { id: 'stay_still', label: 'The block will stay still' },
  { id: 'slide_if_friction_reduced', label: 'It will slide only after friction is reduced' },
];

const SOURCE_LABELS: Record<FieldSource, string> = {
  read_from_diagram: 'Read from diagram',
  missing: 'Not written · Needs confirmation',
  unclear: 'Low confidence · Please check',
};

export function InclinedPlaneWorkspace({ onBackToLanding }: InclinedPlaneWorkspaceProps) {
  const [screen, setScreen] = useState<WorkspaceScreen>('start');
  const [language, setLanguage] = useState<LanguageOption>('English');

  // Screen 1 & 2 state
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [extraction, setExtraction] = useState<ExtractionResponse | null>(null);

  // Editable verification fields
  const [angleInput, setAngleInput] = useState<string>('');
  const [massInput, setMassInput] = useState<string>('');
  const [frictionInput, setFrictionInput] = useState<string>('');
  const [assumedFrictionless, setAssumedFrictionless] = useState<boolean>(false);

  // Screen 3 simulation state
  const [confirmedParams, setConfirmedParams] = useState<ConfirmedParameters | null>(null);
  const [prediction, setPrediction] = useState<PredictionChoice | null>(null);
  const [hasPlayedOnce, setHasPlayedOnce] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);

  const [simAngle, setSimAngle] = useState<number>(30);
  const [simMass, setSimMass] = useState<number>(2);
  const [simFriction, setSimFriction] = useState<number>(0);
  const [simGravity] = useState<number>(9.81);
  const [simAssumedFrictionless, setSimAssumedFrictionless] = useState<boolean>(false);
  const [liveOutcome, setLiveOutcome] = useState<SimulationOutcome | null>(null);

  // Screen 4 teach-back state
  const [explanationText, setExplanationText] = useState<string>('');
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speechNotice, setSpeechNotice] = useState<string>('');
  const [grading, setGrading] = useState<boolean>(false);
  const [gradeError, setGradeError] = useState<string>('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Screen 5 understanding check state
  const [teachBackResult, setTeachBackResult] = useState<TeachBackResponse | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Clean up speech recognition on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const runExtraction = async (dataUrl: string, mimeType: string) => {
    setExtracting(true);
    setExtractError('');
    setImageDataUrl(dataUrl);

    try {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType,
          language,
        }),
      });

      const payload = (await response.json()) as ExtractionResponse & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || 'Could not extract diagram values.');
      }

      setExtraction(payload);
      setAngleInput(
        payload.parameters.angle_degrees !== null ? String(payload.parameters.angle_degrees) : ''
      );
      setMassInput(payload.parameters.mass_kg !== null ? String(payload.parameters.mass_kg) : '');
      setFrictionInput(
        payload.parameters.friction_coefficient !== null
          ? String(payload.parameters.friction_coefficient)
          : ''
      );
      setAssumedFrictionless(false);
      setScreen('verify');
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Diagram analysis failed.');
    } finally {
      setExtracting(false);
    }
  };

  const handleFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          void runExtraction(rawDataUrl, file.type || 'image/jpeg');
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.86);
        void runExtraction(compressedUrl, 'image/jpeg');
      };
      img.onerror = () => {
        setExtractError('Could not decode the selected image. Please try PNG, JPEG, or WebP.');
      };
      img.src = rawDataUrl;
    };
    reader.onerror = () => {
      setExtractError('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSampleClick = async (spec: SampleDiagramSpec) => {
    setExtractError('');
    setExtracting(true);
    try {
      const pngUrl = await sampleSpecToPngDataUrl(spec);
      await runExtraction(pngUrl, 'image/png');
    } catch (err) {
      setExtracting(false);
      setExtractError(err instanceof Error ? err.message : 'Could not load sample diagram.');
    }
  };

  // Screen 2 validation
  const verificationStatus = useMemo(() => {
    const parsedAngle = Number(angleInput);
    const parsedMass = Number(massInput);
    const parsedFriction = frictionInput.trim() === '' ? null : Number(frictionInput);

    const angleValid = angleInput.trim() !== '' && Number.isFinite(parsedAngle) && parsedAngle >= 1 && parsedAngle <= 89;
    const massValid = massInput.trim() !== '' && Number.isFinite(parsedMass) && parsedMass >= 0.1 && parsedMass <= 500;
    const frictionValid =
      assumedFrictionless ||
      (parsedFriction !== null && Number.isFinite(parsedFriction) && parsedFriction >= 0 && parsedFriction <= 2);

    const isInclinedPlane = extraction?.diagram_type === 'inclined_plane';
    const canProceed = isInclinedPlane && angleValid && massValid && frictionValid;

    return {
      parsedAngle,
      parsedMass,
      parsedFriction: assumedFrictionless ? 0 : (parsedFriction ?? 0),
      angleValid,
      massValid,
      frictionValid,
      isInclinedPlane,
      canProceed,
    };
  }, [angleInput, massInput, frictionInput, assumedFrictionless, extraction]);

  const handleConfirmValues = () => {
    if (!verificationStatus.canProceed) return;

    const confirmed: ConfirmedParameters = {
      angle_degrees: verificationStatus.parsedAngle,
      mass_kg: verificationStatus.parsedMass,
      friction_coefficient: verificationStatus.parsedFriction,
      gravity_mps2: extraction?.parameters.gravity_mps2 ?? 9.81,
      assumedFrictionless,
    };

    setConfirmedParams(confirmed);
    setSimAngle(confirmed.angle_degrees);
    setSimMass(confirmed.mass_kg);
    setSimFriction(confirmed.friction_coefficient);
    setSimAssumedFrictionless(confirmed.assumedFrictionless);
    setPrediction(null);
    setHasPlayedOnce(false);
    setIsPlaying(false);
    setResetSignal((n) => n + 1);
    setLiveOutcome(
      computeInclinedPlaneOutcome(
        confirmed.angle_degrees,
        confirmed.mass_kg,
        confirmed.friction_coefficient,
        confirmed.gravity_mps2,
        confirmed.assumedFrictionless
      )
    );
    setScreen('simulate');
  };

  const handleOutcomeChange = useCallback((outcome: SimulationOutcome) => {
    setLiveOutcome(outcome);
  }, []);

  const handleTogglePlay = () => {
    if (!prediction) return;
    setHasPlayedOnce(true);
    setIsPlaying((p) => !p);
  };

  const handleResetSim = () => {
    setIsPlaying(false);
    setResetSignal((n) => n + 1);
  };

  const handleFrictionSliderChange = (nextVal: number) => {
    setSimFriction(nextVal);
    if (nextVal > 0 && simAssumedFrictionless) {
      setSimAssumedFrictionless(false);
    }
  };

  // Optional browser speech-to-text on Screen 4
  const handleToggleSpeech = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechNotice('Voice dictation is not supported in this browser. Type your explanation above.');
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = LANGUAGE_TO_SPEECH_LOCALE[language];
      recognition.interimResults = false;
      recognition.continuous = true;

      recognition.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        const transcript = event.results[lastIdx]?.[0]?.transcript?.trim();
        if (transcript) {
          setExplanationText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
        setSpeechNotice('Microphone unavailable or permission declined. You can continue typing above.');
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setSpeechNotice('');
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setSpeechNotice('Could not start voice dictation. Please type your explanation above.');
    }
  };

  const handleSubmitTeachBack = async () => {
    if (explanationText.trim().length < 3) {
      setGradeError('Please write a short explanation before checking your understanding.');
      return;
    }

    recognitionRef.current?.stop();
    setIsListening(false);
    setGrading(true);
    setGradeError('');

    const currentOutcome =
      liveOutcome ??
      computeInclinedPlaneOutcome(
        simAngle,
        simMass,
        simFriction,
        simGravity,
        simAssumedFrictionless
      );

    try {
      const response = await fetch('/api/teach-back', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmedParameters: confirmedParams ?? {
            angle_degrees: simAngle,
            mass_kg: simMass,
            friction_coefficient: simFriction,
            gravity_mps2: simGravity,
            assumedFrictionless: simAssumedFrictionless,
          },
          simulationOutcome: currentOutcome,
          rubricPrinciples: extraction?.rubric_principles ?? [],
          studentExplanation: explanationText.trim(),
          language,
        }),
      });

      const payload = (await response.json()) as TeachBackResponse & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || 'Could not evaluate explanation.');
      }

      setTeachBackResult(payload);
      setScreen('understandingCheck');
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : 'Failed to grade explanation.');
    } finally {
      setGrading(false);
    }
  };

  const handleTryAnotherDiagram = () => {
    setScreen('start');
    setExtraction(null);
    setImageDataUrl('');
    setExplanationText('');
    setTeachBackResult(null);
    setExtractError('');
    setGradeError('');
  };

  const stepsMeta: Array<{ id: WorkspaceScreen; label: string; enabled: boolean }> = [
    { id: 'start', label: '1. Start', enabled: true },
    { id: 'verify', label: '2. Verify', enabled: Boolean(extraction) },
    { id: 'simulate', label: '3. Simulate', enabled: Boolean(confirmedParams) },
    { id: 'teachBack', label: '4. Teach Back', enabled: Boolean(confirmedParams) },
    { id: 'understandingCheck', label: '5. Check', enabled: Boolean(teachBackResult) },
  ];

  const currentOutcome =
    liveOutcome ??
    computeInclinedPlaneOutcome(simAngle, simMass, simFriction, simGravity, simAssumedFrictionless);

  return (
    <div className="min-h-screen text-[#1B2A36]">
      {/* Workspace Header */}
      <header className="sticky top-0 z-40 border-b border-[#DCD4C6] bg-[#F6F2E9]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:gap-8 sm:px-6 sm:py-3.5">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex min-h-[40px] items-center gap-2 font-display text-lg font-bold tracking-tight text-[#1B2A36] whitespace-nowrap shrink-0 hover:text-[#35664C]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>KalaKriti</span>
          </button>

          <nav className="hidden md:flex items-center gap-2" aria-label="Workspace progress">
            {stepsMeta.map((step) => (
              <button
                key={step.id}
                type="button"
                disabled={!step.enabled}
                onClick={() => step.enabled && setScreen(step.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  screen === step.id
                    ? 'bg-[#1B2A36] text-[#F6F2E9]'
                    : step.enabled
                      ? 'text-[#4F5B66] hover:bg-[#EAE3D5] hover:text-[#1B2A36]'
                      : 'cursor-not-allowed text-[#9CA3AF]'
                }`}
              >
                {step.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="workspace-lang" className="sr-only">
              Language
            </label>
            <select
              id="workspace-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageOption)}
              className="min-h-[40px] rounded-lg border border-[#DCD4C6] bg-[#FBF9F4] px-3 py-1.5 text-xs font-medium text-[#1B2A36] focus:border-[#35664C] focus:outline-none"
            >
              <option value="English">English</option>
              <option value="Hindi">हिंदी (Hindi)</option>
              <option value="Marathi">मराठी (Marathi)</option>
            </select>
          </div>
        </div>

        {/* Mobile compact progress strip */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-[#EAE3D5] bg-[#FBF9F4] px-4 py-2 md:hidden">
          {stepsMeta.map((step) => (
            <button
              key={step.id}
              type="button"
              disabled={!step.enabled}
              onClick={() => step.enabled && setScreen(step.id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium ${
                screen === step.id
                  ? 'bg-[#35664C] text-white'
                  : step.enabled
                    ? 'text-[#1B2A36]'
                    : 'text-[#9CA3AF]'
              }`}
            >
              {step.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
        {/* SCREEN 1 — START */}
        {screen === 'start' && (
          <section className="space-y-8">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <p className="text-xs font-medium text-[#8C4E2C]">
                  Inclined-Plane Interactive Lab · Step 1 of 5
                </p>
                <h1
                  className="mt-2 font-display font-bold tracking-tight text-[#1B2A36]"
                  style={{
                    fontSize: 'clamp(2rem, 3.8vw, 3.2rem)',
                    lineHeight: 1.08,
                    textWrap: 'balance',
                  }}
                >
                  Draw it. Predict it. Watch physics grade you.
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#4F5B66] sm:text-base">
                  Upload a notebook photo of an inclined-plane problem, capture one with your camera, or choose a sample sketch below to begin.
                </p>

                {/* Language selector */}
                <div className="mt-6">
                  <span className="mb-2 block text-xs font-semibold text-[#1B2A36]">
                    Explanation &amp; Feedback Language
                  </span>
                  <div className="inline-grid grid-cols-3 gap-1.5 rounded-xl border border-[#DCD4C6] bg-[#FBF9F4] p-1">
                    {(['English', 'Hindi', 'Marathi'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setLanguage(lang)}
                        className={`min-h-[44px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                          language === lang
                            ? 'bg-[#35664C] text-white'
                            : 'text-[#4F5B66] hover:text-[#1B2A36]'
                        }`}
                      >
                        {lang === 'English' ? 'English' : lang === 'Hindi' ? 'हिंदी' : 'मराठी'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Upload & Camera buttons */}
                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileSelected}
                    className="hidden"
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileSelected}
                    className="hidden"
                  />

                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#35664C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#2B543E] disabled:opacity-60"
                  >
                    {extracting ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{extracting ? 'Reading diagram…' : 'Upload Diagram Photo'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#DCD4C6] bg-[#FBF9F4] px-5 py-3 text-sm font-semibold text-[#1B2A36] transition-colors hover:border-[#639376] disabled:opacity-60"
                  >
                    <Camera className="h-4 w-4 text-[#35664C]" aria-hidden="true" />
                    <span>Capture with Camera</span>
                  </button>
                </div>

                {/* Privacy note */}
                <p className="mt-4 flex items-start gap-2 text-xs text-[#6C7680]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#35664C]" aria-hidden="true" />
                  <span>
                    The image is sent to Google Gemini for analysis and is not stored by KalaKriti.
                  </span>
                </p>

                {extractError ? (
                  <div
                    role="alert"
                    className="mt-4 rounded-xl border border-[#C88055] bg-[#F4E1D2] px-4 py-3 text-xs font-medium text-[#8C4E2C]"
                  >
                    {extractError}
                  </div>
                ) : null}
              </div>

              <div className="rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4] p-5 sm:p-6 lg:col-span-5">
                <p className="font-mono text-xs font-medium text-[#35664C]">
                  SESSION LOOP · 2 AI CALLS TOTAL
                </p>
                <ol className="mt-4 space-y-3 text-sm text-[#4F5B66]">
                  <li>
                    <span className="font-semibold text-[#1B2A36]">1. Extract:</span> Gemini reads angles, mass, and friction without inventing missing values.
                  </li>
                  <li>
                    <span className="font-semibold text-[#1B2A36]">2. Confirm:</span> You verify numbers or explicitly assume frictionless.
                  </li>
                  <li>
                    <span className="font-semibold text-[#1B2A36]">3. Predict &amp; Simulate:</span> Predict motion, then run live Matter.js physics with zero AI calls.
                  </li>
                  <li>
                    <span className="font-semibold text-[#1B2A36]">4. Teach Back:</span> Explain in English, हिंदी, or मराठी to receive your Understanding Check.
                  </li>
                </ol>
              </div>
            </div>

            {/* Three Sample Inclined-Plane Diagrams */}
            <div className="border-t border-[#DCD4C6] pt-8">
              <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#1B2A36]">
                    Or start with a sample inclined-plane diagram
                  </h2>
                  <p className="mt-1 text-sm text-[#4F5B66]">
                    Each sample runs through the real extraction step so you can inspect how missing or clear values behave.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {SAMPLE_DIAGRAMS.map((spec) => (
                  <button
                    key={spec.id}
                    type="button"
                    disabled={extracting}
                    onClick={() => void handleSampleClick(spec)}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4] text-left transition-colors hover:border-[#35664C] disabled:opacity-60"
                  >
                    <div
                      className="aspect-[16/10] w-full overflow-hidden border-b border-[#DCD4C6] bg-[#FBF8F0]"
                      dangerouslySetInnerHTML={{ __html: buildSampleDiagramSvg(spec) }}
                    />
                    <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                      <div>
                        <p className="font-mono text-xs text-[#8C4E2C]">{spec.tag}</p>
                        <h3 className="mt-1 font-display text-lg font-semibold text-[#1B2A36] group-hover:text-[#35664C]">
                          {spec.title}
                        </h3>
                        <p className="mt-1 font-mono text-xs text-[#4F5B66]">{spec.subtitle}</p>
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#35664C]">
                        <span>Analyze this sample</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* SCREEN 2 — VERIFY WHAT GEMINI READ */}
        {screen === 'verify' && extraction && (
          <section className="space-y-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium text-[#8C4E2C]">
                  Step 2 of 5 · Verify Extracted Values
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold text-[#1B2A36] sm:text-3xl">
                  Confirm what Gemini read from your diagram
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setScreen('start')}
                className="min-h-[40px] self-start text-xs font-semibold text-[#4F5B66] underline underline-offset-4 hover:text-[#1B2A36]"
              >
                Upload a different image
              </button>
            </div>

            {/* Unsupported / Ambiguous archetype warning */}
            {!verificationStatus.isInclinedPlane ? (
              <div className="rounded-2xl border border-[#C88055] bg-[#F4E1D2] p-6">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#8C4E2C]" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#1B2A36]">
                      {extraction.diagram_type === 'ambiguous'
                        ? 'This diagram looks ambiguous'
                        : extraction.diagram_type === 'unsupported'
                          ? 'This diagram type is not supported yet'
                          : `Detected "${extraction.diagram_type.replace('_', ' ')}" — this vertical slice runs Inclined Plane`}
                    </h2>
                    <p className="mt-1.5 text-sm text-[#4F5B66]">
                      KalaKriti supports three physics archetypes: <strong className="text-[#1B2A36]">Inclined plane</strong>, <strong className="text-[#1B2A36]">Projectile motion</strong>, and <strong className="text-[#1B2A36]">Simple pendulum</strong>. This preview slice simulates <strong className="text-[#1B2A36]">Inclined plane</strong> diagrams.
                    </p>
                    <p className="mt-2 text-xs text-[#8C4E2C]">{extraction.confirmation_note}</p>

                    <div className="mt-5 flex flex-wrap gap-2.5">
                      {SAMPLE_DIAGRAMS.map((spec) => (
                        <button
                          key={spec.id}
                          type="button"
                          disabled={extracting}
                          onClick={() => void handleSampleClick(spec)}
                          className="min-h-[44px] rounded-lg bg-[#35664C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2B543E]"
                        >
                          Load sample: {spec.title}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Left: Uploaded Diagram + Note */}
                <div className="space-y-4 lg:col-span-5">
                  <div className="overflow-hidden rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4]">
                    {imageDataUrl ? (
                      <img
                        src={imageDataUrl}
                        alt="Uploaded physics diagram for verification"
                        className="h-auto w-full object-contain"
                      />
                    ) : null}
                  </div>

                  <div className="rounded-xl border border-[#DCD4C6] bg-[#FBF9F4] p-4 text-sm">
                    <div className="flex items-center justify-between text-xs text-[#6C7680]">
                      <span>Extraction confidence</span>
                      <span className="font-mono font-medium text-[#1B2A36] tabular-nums">
                        {Math.round(extraction.confidence * 100)}%
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-medium text-[#1B2A36]">
                      {extraction.confirmation_note}
                    </p>
                    {extraction.explanation ? (
                      <p className="mt-1.5 text-xs leading-relaxed text-[#4F5B66]">
                        {extraction.explanation}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Right: Verification Table */}
                <div className="rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4] p-5 sm:p-6 lg:col-span-7">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#DCD4C6] text-xs font-semibold text-[#6C7680]">
                          <th className="py-2.5 pr-3">Field</th>
                          <th className="py-2.5 px-3">Value</th>
                          <th className="py-2.5 pl-3">Source</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAE3D5]">
                        {/* Diagram Type */}
                        <tr>
                          <td className="py-3.5 pr-3 font-medium text-[#1B2A36]">Diagram type</td>
                          <td className="py-3.5 px-3 font-mono text-sm text-[#35664C]">
                            Inclined plane
                          </td>
                          <td className="py-3.5 pl-3 text-xs text-[#4F5B66]">
                            Read from diagram
                          </td>
                        </tr>

                        {/* Angle */}
                        <tr
                          className={
                            !verificationStatus.angleValid ||
                            extraction.field_sources.angle_degrees !== 'read_from_diagram'
                              ? 'bg-[#F4E1D2]/50'
                              : ''
                          }
                        >
                          <td className="py-3.5 pr-3 font-medium text-[#1B2A36]">
                            <label htmlFor="verify-angle">Angle (θ)</label>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                id="verify-angle"
                                type="number"
                                min={1}
                                max={89}
                                step="any"
                                value={angleInput}
                                onChange={(e) => setAngleInput(e.target.value)}
                                placeholder="e.g. 30"
                                className="min-h-[42px] w-24 rounded-lg border border-[#DCD4C6] bg-white px-3 py-1.5 font-mono text-sm text-[#1B2A36] tabular-nums focus:border-[#35664C] focus:outline-none"
                              />
                              <span className="font-mono text-xs text-[#4F5B66]">°</span>
                            </div>
                          </td>
                          <td className="py-3.5 pl-3 text-xs">
                            <span
                              className={
                                extraction.field_sources.angle_degrees === 'read_from_diagram' &&
                                verificationStatus.angleValid
                                  ? 'text-[#35664C]'
                                  : 'font-medium text-[#8C4E2C]'
                              }
                            >
                              {verificationStatus.angleValid
                                ? SOURCE_LABELS[extraction.field_sources.angle_degrees]
                                : 'Needs valid angle (1–89°)'}
                            </span>
                          </td>
                        </tr>

                        {/* Mass */}
                        <tr
                          className={
                            !verificationStatus.massValid ||
                            extraction.field_sources.mass_kg !== 'read_from_diagram'
                              ? 'bg-[#F4E1D2]/50'
                              : ''
                          }
                        >
                          <td className="py-3.5 pr-3 font-medium text-[#1B2A36]">
                            <label htmlFor="verify-mass">Mass (m)</label>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                id="verify-mass"
                                type="number"
                                min={0.1}
                                max={500}
                                step="any"
                                value={massInput}
                                onChange={(e) => setMassInput(e.target.value)}
                                placeholder="e.g. 2"
                                className="min-h-[42px] w-24 rounded-lg border border-[#DCD4C6] bg-white px-3 py-1.5 font-mono text-sm text-[#1B2A36] tabular-nums focus:border-[#35664C] focus:outline-none"
                              />
                              <span className="font-mono text-xs text-[#4F5B66]">kg</span>
                            </div>
                          </td>
                          <td className="py-3.5 pl-3 text-xs">
                            <span
                              className={
                                extraction.field_sources.mass_kg === 'read_from_diagram' &&
                                verificationStatus.massValid
                                  ? 'text-[#35664C]'
                                  : 'font-medium text-[#8C4E2C]'
                              }
                            >
                              {verificationStatus.massValid
                                ? SOURCE_LABELS[extraction.field_sources.mass_kg]
                                : 'Needs valid mass (> 0 kg)'}
                            </span>
                          </td>
                        </tr>

                        {/* Friction Coefficient */}
                        <tr
                          className={
                            !verificationStatus.frictionValid ||
                            (extraction.field_sources.friction_coefficient !== 'read_from_diagram' &&
                              !assumedFrictionless)
                              ? 'bg-[#F4E1D2]/65'
                              : ''
                          }
                        >
                          <td className="py-3.5 pr-3 font-medium text-[#1B2A36]">
                            <label htmlFor="verify-friction">Friction coefficient (μ)</label>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="space-y-2">
                              <input
                                id="verify-friction"
                                type="number"
                                min={0}
                                max={2}
                                step="0.01"
                                disabled={assumedFrictionless}
                                value={assumedFrictionless ? '0' : frictionInput}
                                onChange={(e) => {
                                  setAssumedFrictionless(false);
                                  setFrictionInput(e.target.value);
                                }}
                                placeholder="Not written"
                                className="min-h-[42px] w-28 rounded-lg border border-[#DCD4C6] bg-white px-3 py-1.5 font-mono text-sm text-[#1B2A36] tabular-nums focus:border-[#35664C] focus:outline-none disabled:bg-[#F6F2E9] disabled:text-[#6C7680]"
                              />
                              <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-[#1B2A36]">
                                <input
                                  type="checkbox"
                                  checked={assumedFrictionless}
                                  onChange={(e) => setAssumedFrictionless(e.target.checked)}
                                  className="h-4 w-4 accent-[#35664C]"
                                />
                                <span>Assume frictionless (μ = 0)</span>
                              </label>
                            </div>
                          </td>
                          <td className="py-3.5 pl-3 text-xs">
                            {assumedFrictionless ? (
                              <span className="font-medium text-[#8C4E2C]">
                                Assumed frictionless by student
                              </span>
                            ) : frictionInput.trim() !== '' && verificationStatus.frictionValid ? (
                              <span
                                className={
                                  extraction.field_sources.friction_coefficient === 'read_from_diagram'
                                    ? 'text-[#35664C]'
                                    : 'font-medium text-[#35664C]'
                                }
                              >
                                {extraction.field_sources.friction_coefficient === 'read_from_diagram'
                                  ? 'Read from diagram'
                                  : 'Confirmed by student'}
                              </span>
                            ) : (
                              <span className="font-medium text-[#8C4E2C]">
                                Not written · Enter μ or choose Assume frictionless
                              </span>
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-6 flex flex-col items-stretch justify-between gap-3 border-t border-[#EAE3D5] pt-5 sm:flex-row sm:items-center">
                    <p className="text-xs text-[#4F5B66]">
                      {verificationStatus.canProceed
                        ? 'All required values confirmed. Zero AI calls are used during simulation.'
                        : 'Confirm angle, mass, and friction (or Assume frictionless) to proceed.'}
                    </p>
                    <button
                      type="button"
                      disabled={!verificationStatus.canProceed}
                      onClick={handleConfirmValues}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#35664C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2B543E] disabled:cursor-not-allowed disabled:bg-[#9CA3AF]"
                    >
                      <span>Confirm &amp; Open Simulation</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* SCREEN 3 — PREDICT AND SIMULATE */}
        {screen === 'simulate' && confirmedParams && (
          <section className="space-y-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium text-[#35664C]">
                  Step 3 of 5 · Predict &amp; Simulate
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold text-[#1B2A36] sm:text-3xl">
                  Predict first, then explore the forces
                </h1>
              </div>

              {simAssumedFrictionless ? (
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#C88055] bg-[#F4E1D2] px-3.5 py-2 text-xs font-semibold text-[#8C4E2C]">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Friction assumed to be 0</span>
                </div>
              ) : null}
            </div>

            {/* Mandatory Prediction Gate before Play */}
            <div className="rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4] p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div>
                  <p className="font-mono text-xs font-medium text-[#8C4E2C]">
                    PREDICTION CHECK BEFORE PLAY
                  </p>
                  <h2 className="mt-1 font-display text-lg font-semibold text-[#1B2A36]">
                    Will the block slide, stay still, or slide only after friction is reduced?
                  </h2>
                </div>

                {prediction && hasPlayedOnce ? (
                  <p className="text-xs font-medium text-[#35664C]">
                    Observed state:{' '}
                    {currentOutcome.isMoving
                      ? `Sliding down at ${currentOutcome.accelerationMps2.toFixed(2)} m/s²`
                      : 'Stationary (static friction balances gravity component)'}
                  </p>
                ) : null}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {PREDICTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPrediction(opt.id)}
                    className={`min-h-[48px] rounded-xl border px-4 py-2.5 text-left text-xs font-semibold transition-colors ${
                      prediction === opt.id
                        ? 'border-[#35664C] bg-[#E0EAE2] text-[#1B2A36]'
                        : 'border-[#DCD4C6] bg-[#F6F2E9] text-[#4F5B66] hover:border-[#639376] hover:text-[#1B2A36]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Main Matter.js Simulation + Controls */}
            <div className="rounded-2xl border border-[#2C3E4D] bg-[#1B2A36] p-4 text-[#F6F2E9] sm:p-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <InclinedPlaneMatterCanvas
                    angleDegrees={simAngle}
                    massKg={simMass}
                    frictionCoeff={simFriction}
                    gravityMps2={simGravity}
                    assumedFrictionless={simAssumedFrictionless}
                    isPlaying={isPlaying}
                    resetSignal={resetSignal}
                    onOutcomeChange={handleOutcomeChange}
                  />

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!prediction}
                        onClick={handleTogglePlay}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#35664C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2B543E] disabled:cursor-not-allowed disabled:bg-[#2C3E4D] disabled:text-slate-400"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="h-4 w-4" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-4 w-4" aria-hidden="true" />
                            <span>{prediction ? 'Play Simulation' : 'Select a prediction to Play'}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleResetSim}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#3E5263] bg-[#13202B] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-400 hover:text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setScreen('teachBack');
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#E2AA7E] px-4 py-2 text-xs font-bold text-[#1B2A36] transition-colors hover:bg-[#d89968]"
                    >
                      <span>Teach It Back</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Parameter Sliders & Deterministic Readouts */}
                <div className="flex flex-col justify-between space-y-5 lg:col-span-4">
                  <div className="space-y-4">
                    <h3 className="font-display text-lg font-semibold text-[#F6F2E9]">
                      Live Parameters
                    </h3>

                    <div className="py-1">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <label htmlFor="sim-angle-slider" className="font-medium text-slate-200">
                          Slope Angle (θ)
                        </label>
                        <span className="font-mono text-[#7BC49D] tabular-nums">{simAngle}°</span>
                      </div>
                      <input
                        id="sim-angle-slider"
                        type="range"
                        min={5}
                        max={60}
                        step={1}
                        value={simAngle}
                        onChange={(e) => setSimAngle(Number(e.target.value))}
                        className="kalakriti-slider w-full"
                      />
                    </div>

                    <div className="py-1">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <label htmlFor="sim-friction-slider" className="font-medium text-slate-200">
                          Friction (μ)
                        </label>
                        <span className="font-mono text-[#E2AA7E] tabular-nums">
                          {simFriction.toFixed(2)}
                        </span>
                      </div>
                      <input
                        id="sim-friction-slider"
                        type="range"
                        min={0}
                        max={0.8}
                        step={0.01}
                        value={simFriction}
                        onChange={(e) => handleFrictionSliderChange(Number(e.target.value))}
                        className="kalakriti-slider w-full"
                      />
                    </div>

                    <div className="py-1">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <label htmlFor="sim-mass-slider" className="font-medium text-slate-200">
                          Block Mass (m)
                        </label>
                        <span className="font-mono text-[#7BC49D] tabular-nums">
                          {simMass.toFixed(1).replace(/\.0$/, '')} kg
                        </span>
                      </div>
                      <input
                        id="sim-mass-slider"
                        type="range"
                        min={0.5}
                        max={25}
                        step={0.5}
                        value={simMass}
                        onChange={(e) => setSimMass(Number(e.target.value))}
                        className="kalakriti-slider w-full"
                      />
                    </div>
                  </div>

                  {/* Calculated Values */}
                  <div className="space-y-3 border-t border-[#2C3E4D] pt-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300">State</span>
                      <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#F6F2E9]">
                        {currentOutcome.isMoving ? (
                          <>
                            <AlertTriangle className="h-3.5 w-3.5 text-[#E2AA7E]" aria-hidden="true" />
                            <span>SLIDING</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#7BC49D]" aria-hidden="true" />
                            <span>STATIONARY</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-lg bg-[#13202B] p-2.5">
                        <div className="text-slate-400">Parallel (mg·sinθ)</div>
                        <div className="mt-1 font-mono text-sm font-medium text-[#7BC49D] tabular-nums">
                          {currentOutcome.parallelForceN.toFixed(1)} N
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#13202B] p-2.5">
                        <div className="text-slate-400">Max Friction (μN)</div>
                        <div className="mt-1 font-mono text-sm font-medium text-[#E2AA7E] tabular-nums">
                          {currentOutcome.maxFrictionN.toFixed(1)} N
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#13202B] p-2.5">
                        <div className="text-slate-400">Normal Force (N)</div>
                        <div className="mt-1 font-mono text-sm font-medium text-[#F6F2E9] tabular-nums">
                          {currentOutcome.normalN.toFixed(1)} N
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#13202B] p-2.5">
                        <div className="text-slate-400">Acceleration (a)</div>
                        <div className="mt-1 font-mono text-sm font-medium text-[#7BC49D] tabular-nums">
                          {currentOutcome.accelerationMps2.toFixed(2)} m/s²
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* SCREEN 4 — TEACH IT BACK */}
        {screen === 'teachBack' && confirmedParams && (
          <section className="mx-auto max-w-3xl space-y-6">
            <div>
              <p className="text-xs font-medium text-[#8C4E2C]">
                Step 4 of 5 · Teach It Back
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#1B2A36] sm:text-3xl">
                Explain in your own words why the block moved or stayed still.
              </h1>
              <p className="mt-2 text-sm text-[#4F5B66]">
                Use the angle and friction in your answer. You can write in English, हिंदी, or मराठी.
              </p>
            </div>

            {/* Active Simulation Snapshot */}
            <div className="rounded-xl border border-[#DCD4C6] bg-[#FBF9F4] p-4 text-xs text-[#4F5B66]">
              <span className="font-semibold text-[#1B2A36]">Current simulation state:</span>{' '}
              <span className="font-mono tabular-nums">
                θ = {simAngle}° · m = {simMass} kg · μ = {simFriction.toFixed(2)} ·{' '}
                {currentOutcome.isMoving
                  ? `Sliding (a = ${currentOutcome.accelerationMps2.toFixed(2)} m/s²)`
                  : 'Stationary (a = 0 m/s²)'}
              </span>
            </div>

            <div className="rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4] p-5 sm:p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="teach-back-input" className="text-xs font-semibold text-[#1B2A36]">
                  Your Explanation ({language})
                </label>

                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    isListening
                      ? 'border-[#C88055] bg-[#F4E1D2] text-[#8C4E2C]'
                      : 'border-[#DCD4C6] bg-[#F6F2E9] text-[#1B2A36] hover:border-[#639376]'
                  }`}
                >
                  {isListening ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Stop Voice Dictation</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 text-[#35664C]" aria-hidden="true" />
                      <span>Optional Voice Input</span>
                    </>
                  )}
                </button>
              </div>

              <textarea
                id="teach-back-input"
                rows={5}
                value={explanationText}
                onChange={(e) => setExplanationText(e.target.value)}
                placeholder="For example: As the angle increases, the gravity component down the slope grows larger while normal force and friction decrease, so the block slides when gravity along the slope exceeds friction."
                className="w-full rounded-xl border border-[#DCD4C6] bg-white p-3.5 text-sm leading-relaxed text-[#1B2A36] placeholder:text-[#8E969E] focus:border-[#35664C] focus:outline-none"
              />

              {speechNotice ? (
                <p className="mt-2 text-xs text-[#6C7680]">{speechNotice}</p>
              ) : null}

              {gradeError ? (
                <p role="alert" className="mt-3 text-xs font-medium text-[#8C4E2C]">
                  {gradeError}
                </p>
              ) : null}

              <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => setScreen('simulate')}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 text-xs font-semibold text-[#4F5B66] hover:text-[#1B2A36]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to Simulation</span>
                </button>

                <button
                  type="button"
                  disabled={grading}
                  onClick={() => void handleSubmitTeachBack()}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#35664C] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2B543E] disabled:opacity-60"
                >
                  {grading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  <span>{grading ? 'Checking understanding…' : 'Submit Explanation'}</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* SCREEN 5 — UNDERSTANDING CHECK */}
        {screen === 'understandingCheck' && teachBackResult && (
          <section className="mx-auto max-w-3xl space-y-6">
            <div>
              <p className="text-xs font-medium text-[#35664C]">
                Step 5 of 5 · Understanding Check
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#1B2A36] sm:text-3xl">
                Understanding Check
              </h1>
            </div>

            {/* Rubric Coverage Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#1B2A36] px-5 py-4 text-[#F6F2E9]">
              <div>
                <p className="font-mono text-xs text-[#E2AA7E]">RUBRIC COVERAGE</p>
                <p className="mt-1 font-display text-xl font-bold tabular-nums">
                  {teachBackResult.rubric_coverage} of 3 principles
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span>Language: {language}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <article className="rounded-2xl border border-[#639376] bg-[#E0EAE2] p-5">
                <p className="font-mono text-xs font-semibold text-[#35664C]">
                  ONE THING YOU GOT RIGHT
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#1B2A36]">
                  {teachBackResult.correct_point}
                </p>
              </article>

              <article className="rounded-2xl border border-[#C88055] bg-[#F4E1D2] p-5">
                <p className="font-mono text-xs font-semibold text-[#8C4E2C]">
                  BIGGEST MISCONCEPTION
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#1B2A36]">
                  {teachBackResult.misconception ?? 'No major misconception found'}
                </p>
              </article>
            </div>

            <div className="rounded-2xl border border-[#DCD4C6] bg-[#FBF9F4] p-5 sm:p-6 space-y-5">
              <div>
                <p className="text-xs font-semibold text-[#6C7680]">Feedback</p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#1B2A36]">
                  {teachBackResult.feedback}
                </p>
              </div>

              {teachBackResult.principles_met.length > 0 ? (
                <div className="border-t border-[#EAE3D5] pt-4">
                  <p className="text-xs font-semibold text-[#6C7680]">Principles Demonstrated</p>
                  <ul className="mt-2 space-y-1.5 text-sm text-[#1B2A36]">
                    {teachBackResult.principles_met.map((p) => (
                      <li key={p} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35664C]" aria-hidden="true" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="rounded-xl border border-[#DCD4C6] bg-[#F6F2E9] p-4">
                <p className="font-mono text-xs font-semibold text-[#8C4E2C]">
                  FOLLOW-UP QUESTION
                </p>
                <p className="mt-1.5 text-sm font-medium text-[#1B2A36]">
                  {teachBackResult.follow_up_question}
                </p>
              </div>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => setScreen('simulate')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#35664C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2B543E]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Change a slider &amp; try again</span>
                </button>

                <button
                  type="button"
                  onClick={handleTryAnotherDiagram}
                  className="inline-flex min-h-[44px] items-center justify-center text-xs font-semibold text-[#4F5B66] underline underline-offset-4 hover:text-[#1B2A36]"
                >
                  Try another diagram
                </button>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
