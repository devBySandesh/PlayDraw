export type LanguageOption = 'English' | 'Hindi' | 'Marathi';

export type WorkspaceScreen =
  | 'start'
  | 'verify'
  | 'simulate'
  | 'teachBack'
  | 'understandingCheck';

export type DiagramArchetype =
  | 'inclined_plane'
  | 'projectile'
  | 'simple_pendulum'
  | 'unsupported'
  | 'ambiguous';

export type FieldSource = 'read_from_diagram' | 'missing' | 'unclear';

export interface ExtractedParameters {
  angle_degrees: number | null;
  mass_kg: number | null;
  friction_coefficient: number | null;
  initial_velocity_mps: number | null;
  length_m: number | null;
  height_m: number | null;
  gravity_mps2: number;
}

export interface ExtractionResponse {
  diagram_type: DiagramArchetype;
  confidence: number;
  parameters: ExtractedParameters;
  field_sources: {
    angle_degrees: FieldSource;
    mass_kg: FieldSource;
    friction_coefficient: FieldSource;
  };
  unclear_fields: string[];
  confirmation_note: string;
  explanation: string;
  rubric_principles: string[];
}

export interface ConfirmedParameters {
  angle_degrees: number;
  mass_kg: number;
  friction_coefficient: number;
  gravity_mps2: number;
  assumedFrictionless: boolean;
}

export type PredictionChoice =
  | 'slide'
  | 'stay_still'
  | 'slide_if_friction_reduced';

export interface SimulationOutcome {
  angle_degrees: number;
  mass_kg: number;
  friction_coefficient: number;
  gravity_mps2: number;
  assumedFrictionless: boolean;
  weightN: number;
  normalN: number;
  parallelForceN: number;
  maxFrictionN: number;
  netForceN: number;
  accelerationMps2: number;
  isMoving: boolean;
}

export interface TeachBackResponse {
  correct_point: string;
  misconception: string | null;
  rubric_coverage: number;
  principles_met: string[];
  follow_up_question: string;
  feedback: string;
}
