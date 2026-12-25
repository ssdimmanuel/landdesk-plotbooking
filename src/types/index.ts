export type PlotStatus = 'available' | 'held' | 'booked' | 'blocked';

export type PlotFacing =
  | 'East'
  | 'West'
  | 'North'
  | 'South'
  | 'North-East'
  | 'North-West'
  | 'South-East'
  | 'South-West';

export type AreaUnit = 'sqft' | 'cents' | 'sqyd';

export interface LayoutFeature {
  type: 'road' | 'park' | 'amenity' | 'entrance' | 'cad_path' | 'cad_text';
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  vertical?: boolean;
  /** SVG path `d` attribute for CAD vector lines/polylines */
  d?: string;
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
  fontSize?: number;
  layer?: string;
}

export interface Layout {
  id: string;
  name: string;
  slug: string;
  developer_name: string;
  location: string;
  city: string;
  state: string;
  approval_type: string;
  rera_number: string;
  total_acres: number;
  base_price_per_sqft: number;
  description: string;
  amenities: string[];
  svg_width: number;
  svg_height: number;
  features: LayoutFeature[];
  status: 'active' | 'upcoming' | 'sold_out' | 'archived';
  created_at: string;
}

export interface Plot {
  id: string;
  layout_id: string;
  plot_number: string;
  block: string;
  area_sqft: number;
  dimensions: string;
  facing: PlotFacing;
  is_corner: boolean;
  road_width_ft: number;
  price_per_sqft: number;
  total_price: number;
  status: PlotStatus;
  hold_expires_at: string | null;
  held_by_session: string | null;
  hold_token: string | null;
  svg_x: number;
  svg_y: number;
  svg_width: number;
  svg_height: number;
  svg_points?: string | null;
  updated_at: string;
}

export interface Booking {
  id: string;
  booking_ref: string;
  layout_id: string;
  plot_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_address: string;
  id_proof_last4: string;
  token_amount: number;
  total_price: number;
  notes: string;
  status: 'confirmed' | 'cancelled';
  created_at: string;
}

export interface HoldResult {
  success: boolean;
  hold_token?: string;
  hold_expires_at?: string;
  plot?: Plot;
  error?: string;
}

export interface BookingResult {
  success: boolean;
  booking?: Booking;
  plot?: Plot;
  error?: string;
}

export interface BatchHoldResult {
  success: boolean;
  hold_expires_at?: string;
  plots?: Plot[];
  error?: string;
}

export interface BatchBookingResult {
  success: boolean;
  bookings?: Booking[];
  plots?: Plot[];
  error?: string;
}

export interface ConfirmBatchBookingInput {
  plotIds: string[];
  sessionId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
  idProofLast4: string;
  tokenAmount: number;
  notes: string;
}

export interface ConfirmBookingInput {
  plotId: string;
  sessionId: string;
  holdToken: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
  idProofLast4: string;
  tokenAmount: number;
  notes: string;
}

export interface EditPlotDetailsInput {
  plotId: string;
  area_sqft: number;
  dimensions: string;
  facing: PlotFacing;
  is_corner: boolean;
  road_width_ft: number;
  price_per_sqft: number;
  block: string;
}

export interface BulkRateUpdateInput {
  layoutId: string;
  mode: 'adjust' | 'set_flat';
  amount: number;
  onlyAvailable: boolean;
}

export interface ImportedPlotDraft {
  plot_number: string;
  block: string;
  area_sqft: number;
  dimensions: string;
  facing: PlotFacing;
  is_corner: boolean;
  road_width_ft: number;
  price_per_sqft: number;
  svg_x: number;
  svg_y: number;
  svg_width: number;
  svg_height: number;
  svg_points?: string;
}

export interface NewLayoutInput {
  name: string;
  developer_name: string;
  location: string;
  city: string;
  state: string;
  approval_type: string;
  rera_number: string;
  total_acres: number;
  base_price_per_sqft: number;
  description: string;
  amenities: string[];
  rows: number;
  cols: number;
  defaultAreaSqft: number;
  defaultDimensions: string;
  prefix: string;
  /** Optional DXF-imported geometry & detected plots */
  customSvgWidth?: number;
  customSvgHeight?: number;
  customFeatures?: LayoutFeature[];
  customPlots?: ImportedPlotDraft[];
}
