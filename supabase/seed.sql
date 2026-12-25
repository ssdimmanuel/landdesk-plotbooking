-- Seed data for BhoomiPlot (plbk_ prefixed tables): 3 Realistic Indian Real Estate Layouts

do $$
declare
  v_l1 uuid;
  v_l2 uuid;
  v_l3 uuid;
  v_p1 uuid;
  v_p2 uuid;
  v_p3 uuid;
  v_p4 uuid;
begin
  if exists (select 1 from public.plbk_layouts where slug = 'sri-lakshmi-enclave') then
    return;
  end if;

  -- LAYOUT 1: Sri Lakshmi Enclave — Sarjapur Road, Bengaluru
  insert into public.plbk_layouts (
    name, slug, developer_name, location, city, state,
    approval_type, rera_number, total_acres, base_price_per_sqft,
    description, amenities, svg_width, svg_height, features, status
  ) values (
    'Sri Lakshmi Enclave',
    'sri-lakshmi-enclave',
    'Stone & Acres Plot Developers',
    'Sarjapur - Attibele Road, Near Indus International School',
    'Bengaluru',
    'Karnataka',
    'BMRDA & RERA Approved',
    'PRM/KA/RERA/1251/308/PR/20260114/006421',
    8.5,
    4200,
    'Premium gated plotted development with 40 ft concrete main avenue, underground EB cables, Kaveri water lines, landscaped children''s park, and 24/7 security arch.',
    array['40 ft Main Road', 'Underground Power', '24x7 Security Gate', 'Children''s Park', 'Overhead Water Tank', 'Avenue Plantation', 'Clubhouse & Gym', 'Storm Water Drains'],
    960,
    640,
    '[
      {"type":"road","x":30,"y":275,"width":900,"height":56,"label":"40 FT MAIN AVENUE ROAD"},
      {"type":"road","x":455,"y":40,"width":46,"height":560,"label":"30 FT CROSS RD","vertical":true},
      {"type":"road","x":30,"y":558,"width":900,"height":42,"label":"60 FT SARJAPUR - ATTIBELE HIGHWAY APPROACH"},
      {"type":"park","x":735,"y":60,"width":180,"height":195,"label":"CENTRAL PARK & GAZEBO"},
      {"type":"amenity","x":735,"y":350,"width":180,"height":90,"label":"CLUBHOUSE & OHT"},
      {"type":"entrance","x":438,"y":545,"width":80,"height":24,"label":"MAIN ARCH"}
    ]'::jsonb,
    'active'
  ) returning id into v_l1;

  insert into public.plbk_plots (layout_id, plot_number, block, area_sqft, dimensions, facing, is_corner, road_width_ft, price_per_sqft, status, svg_x, svg_y, svg_width, svg_height) values
    (v_l1, '1',  'A', 1500, '30'' × 50''', 'South', true,  40, 4600, 'booked',    45,  155, 76, 110),
    (v_l1, '2',  'A', 1200, '30'' × 40''', 'South', false, 40, 4200, 'available', 125, 155, 76, 110),
    (v_l1, '3',  'A', 1200, '30'' × 40''', 'South', false, 40, 4200, 'available', 205, 155, 76, 110),
    (v_l1, '4',  'A', 1200, '30'' × 40''', 'South', false, 40, 4200, 'available', 285, 155, 76, 110),
    (v_l1, '5',  'A', 1500, '30'' × 50''', 'South-East', true, 40, 4650, 'available', 365, 155, 82, 110),
    (v_l1, '6',  'A', 1200, '30'' × 40''', 'North', true,  30, 4450, 'available', 45,  55,  76, 94),
    (v_l1, '7',  'A', 1200, '30'' × 40''', 'North', false, 30, 4300, 'booked',    125, 55,  76, 94),
    (v_l1, '8',  'A', 1200, '30'' × 40''', 'North', false, 30, 4300, 'available', 205, 55,  76, 94),
    (v_l1, '9',  'A', 1200, '30'' × 40''', 'North', false, 30, 4300, 'available', 285, 55,  76, 94),
    (v_l1, '10', 'A', 1500, '30'' × 50''', 'North-East', true, 30, 4700, 'available', 365, 55, 82, 94),
    (v_l1, '11', 'B', 1500, '30'' × 50''', 'North-West', true, 30, 4500, 'available', 510, 55, 105, 94),
    (v_l1, '12', 'B', 1800, '36'' × 50''', 'East',  false, 30, 4550, 'available', 620, 55, 105, 94),
    (v_l1, '13', 'B', 1500, '30'' × 50''', 'South-West', true, 40, 4550, 'booked', 510, 155, 105, 110),
    (v_l1, '14', 'B', 2000, '40'' × 50''', 'East',  true,  40, 4800, 'available', 620, 155, 105, 110),
    (v_l1, '15', 'C', 1500, '30'' × 50''', 'North', true,  40, 4650, 'available', 45,  340, 76, 102),
    (v_l1, '16', 'C', 1200, '30'' × 40''', 'North', false, 40, 4350, 'available', 125, 340, 76, 102),
    (v_l1, '17', 'C', 1200, '30'' × 40''', 'North', false, 40, 4350, 'available', 205, 340, 76, 102),
    (v_l1, '18', 'C', 1200, '30'' × 40''', 'North', false, 40, 4350, 'blocked',   285, 340, 76, 102),
    (v_l1, '19', 'C', 1500, '30'' × 50''', 'North-East', true, 40, 4800, 'available', 365, 340, 82, 102),
    (v_l1, '20', 'C', 1600, '40'' × 40''', 'South', true,  60, 4900, 'available', 45,  448, 96, 98),
    (v_l1, '21', 'C', 1600, '40'' × 40''', 'South', false, 60, 4700, 'available', 146, 448, 96, 98),
    (v_l1, '22', 'C', 1600, '40'' × 40''', 'South', false, 60, 4700, 'available', 247, 448, 96, 98),
    (v_l1, '23', 'C', 1800, '45'' × 40''', 'South-East', true, 60, 5000, 'available', 348, 448, 99, 98),
    (v_l1, '24', 'D', 1500, '30'' × 50''', 'North-West', true, 40, 4600, 'available', 510, 340, 105, 102),
    (v_l1, '25', 'D', 1500, '30'' × 50''', 'North', false, 40, 4450, 'available', 620, 340, 105, 102),
    (v_l1, '26', 'D', 2400, '40'' × 60''', 'South', true,  60, 4950, 'available', 510, 448, 132, 98),
    (v_l1, '27', 'D', 2400, '40'' × 60''', 'South', false, 60, 4850, 'available', 647, 448, 132, 98),
    (v_l1, '28', 'D', 2400, '40'' × 60''', 'East',  true,  60, 5100, 'available', 784, 448, 132, 98);

  -- LAYOUT 2: Emerald Greens Phase II — OMR Kelambakkam, Chennai
  insert into public.plbk_layouts (
    name, slug, developer_name, location, city, state,
    approval_type, rera_number, total_acres, base_price_per_sqft,
    description, amenities, svg_width, svg_height, features, status
  ) values (
    'Emerald Greens Phase II',
    'emerald-greens-phase-2',
    'Stone & Acres Plot Developers',
    'OMR Kelambakkam - Vandalur Road, Near Chettinad Hospital',
    'Chennai',
    'Tamil Nadu',
    'DTCP & TNRERA Approved',
    'TN/01/Layout/0482/2026',
    6.2,
    3150,
    'Ready-to-construct residential plots on fast-growing OMR corridor with sweet potable groundwater, blacktop roads, solar street lamps, and Vaastu-compliant layouts.',
    array['Blacktop Roads', 'Sweet Potable Water', 'Solar Street Lights', 'Vaastu Compliant', 'Compound Wall', 'Temple & Park', 'Clear Patta & Chitta'],
    960,
    600,
    '[
      {"type":"road","x":30,"y":255,"width":900,"height":50,"label":"33 FT MAIN BLACKTOP ROAD"},
      {"type":"road","x":30,"y":525,"width":900,"height":40,"label":"OMR KELAMBAKKAM - VANDALUR LINK ROAD"},
      {"type":"park","x":385,"y":55,"width":190,"height":185,"label":"TEMPLE & LOTUS PARK"},
      {"type":"entrance","x":438,"y":512,"width":84,"height":22,"label":"ENTRY GATE"}
    ]'::jsonb,
    'active'
  ) returning id into v_l2;

  insert into public.plbk_plots (layout_id, plot_number, block, area_sqft, dimensions, facing, is_corner, road_width_ft, price_per_sqft, status, svg_x, svg_y, svg_width, svg_height) values
    (v_l2, 'E-1',  'West', 1200, '30'' × 40''', 'South', true,  33, 3350, 'available', 45,  140, 80, 105),
    (v_l2, 'E-2',  'West', 1000, '25'' × 40''', 'South', false, 33, 3150, 'available', 130, 140, 80, 105),
    (v_l2, 'E-3',  'West', 1000, '25'' × 40''', 'South', false, 33, 3150, 'booked',    215, 140, 80, 105),
    (v_l2, 'E-4',  'West', 1200, '30'' × 40''', 'East',  true,  33, 3400, 'available', 300, 140, 78, 105),
    (v_l2, 'E-5',  'West', 1000, '25'' × 40''', 'North', true,  30, 3300, 'available', 45,  50,  80, 84),
    (v_l2, 'E-6',  'West', 1000, '25'' × 40''', 'North', false, 30, 3200, 'available', 130, 50,  80, 84),
    (v_l2, 'E-7',  'West', 1000, '25'' × 40''', 'North', false, 30, 3200, 'available', 215, 50,  80, 84),
    (v_l2, 'E-8',  'West', 1200, '30'' × 40''', 'North-East', true, 30, 3450, 'available', 300, 50, 78, 84),
    (v_l2, 'E-9',  'East', 1200, '30'' × 40''', 'West',  true,  33, 3350, 'available', 585, 140, 80, 105),
    (v_l2, 'E-10', 'East', 1000, '25'' × 40''', 'South', false, 33, 3150, 'available', 670, 140, 80, 105),
    (v_l2, 'E-11', 'East', 1000, '25'' × 40''', 'South', false, 33, 3150, 'available', 755, 140, 80, 105),
    (v_l2, 'E-12', 'East', 1500, '30'' × 50''', 'South-East', true, 33, 3450, 'booked', 840, 140, 80, 105),
    (v_l2, 'E-13', 'East', 1200, '30'' × 40''', 'North', false, 30, 3250, 'available', 585, 50,  80, 84),
    (v_l2, 'E-14', 'East', 1200, '30'' × 40''', 'North', false, 30, 3250, 'available', 670, 50,  80, 84),
    (v_l2, 'E-15', 'East', 1200, '30'' × 40''', 'North', false, 30, 3250, 'available', 755, 50,  80, 84),
    (v_l2, 'E-16', 'East', 1500, '30'' × 50''', 'North-East', true, 30, 3500, 'available', 840, 50, 80, 84),
    (v_l2, 'E-17', 'South', 1500, '30'' × 50''', 'North', true,  33, 3400, 'available', 45,  320, 102, 185),
    (v_l2, 'E-18', 'South', 1500, '30'' × 50''', 'North', false, 33, 3300, 'available', 153, 320, 102, 185),
    (v_l2, 'E-19', 'South', 1500, '30'' × 50''', 'North', false, 33, 3300, 'available', 261, 320, 102, 185),
    (v_l2, 'E-20', 'South', 1800, '36'' × 50''', 'North-East', true, 33, 3550, 'available', 369, 320, 106, 185),
    (v_l2, 'E-21', 'South', 1800, '36'' × 50''', 'North-West', true, 33, 3450, 'available', 485, 320, 106, 185),
    (v_l2, 'E-22', 'South', 1500, '30'' × 50''', 'North', false, 33, 3300, 'available', 597, 320, 102, 185),
    (v_l2, 'E-23', 'South', 1500, '30'' × 50''', 'North', false, 33, 3300, 'available', 705, 320, 102, 185),
    (v_l2, 'E-24', 'South', 1800, '36'' × 50''', 'North-East', true, 33, 3550, 'available', 813, 320, 107, 185);

  -- LAYOUT 3: Deccan Meadows — Shadnagar, Hyderabad
  insert into public.plbk_layouts (
    name, slug, developer_name, location, city, state,
    approval_type, rera_number, total_acres, base_price_per_sqft,
    description, amenities, svg_width, svg_height, features, status
  ) values (
    'Deccan Meadows',
    'deccan-meadows',
    'Stone & Acres Plot Developers',
    'NH-44 Bangalore Highway, Shadnagar Regional Ring Road Corridor',
    'Hyderabad',
    'Telangana',
    'HMDA & TS-RERA Approved',
    'P02400008192',
    12.0,
    2200,
    'Spacious HMDA-approved villa plots along NH-44 near Regional Ring Road with 60 ft entrance avenue, underground drainage, and designer avenue parks.',
    array['HMDA Final Layout', '60 ft Approach Road', 'Underground Drainage', 'Avenue Parks', 'Overhead Water Tank', '100% Vaastu', 'Spot Registration'],
    960,
    580,
    '[
      {"type":"road","x":30,"y":245,"width":900,"height":54,"label":"40 FT INTERNAL CC ROAD"},
      {"type":"road","x":30,"y":505,"width":900,"height":42,"label":"NH-44 SHADNAGAR HIGHWAY APPROACH"},
      {"type":"park","x":45,"y":50,"width":210,"height":175,"label":"AVENUE PARK & WALKWAY"},
      {"type":"amenity","x":45,"y":315,"width":210,"height":170,"label":"COMMUNITY HALL & PLAY AREA"},
      {"type":"entrance","x":438,"y":492,"width":84,"height":22,"label":"MAIN ARCH"}
    ]'::jsonb,
    'active'
  ) returning id into v_l3;

  insert into public.plbk_plots (layout_id, plot_number, block, area_sqft, dimensions, facing, is_corner, road_width_ft, price_per_sqft, status, svg_x, svg_y, svg_width, svg_height) values
    (v_l3, 'D-1',  'North', 1800, '30'' × 60''', 'South', true,  40, 2350, 'available', 275, 50,  122, 175),
    (v_l3, 'D-2',  'North', 1800, '30'' × 60''', 'South', false, 40, 2200, 'available', 403, 50,  122, 175),
    (v_l3, 'D-3',  'North', 1800, '30'' × 60''', 'South', false, 40, 2200, 'booked',    531, 50,  122, 175),
    (v_l3, 'D-4',  'North', 1800, '30'' × 60''', 'South', false, 40, 2200, 'available', 659, 50,  122, 175),
    (v_l3, 'D-5',  'North', 2160, '36'' × 60''', 'East',  true,  40, 2450, 'available', 787, 50,  133, 175),
    (v_l3, 'D-6',  'South', 1800, '30'' × 60''', 'North', true,  40, 2400, 'available', 275, 315, 122, 170),
    (v_l3, 'D-7',  'South', 1800, '30'' × 60''', 'North', false, 40, 2250, 'available', 403, 315, 122, 170),
    (v_l3, 'D-8',  'South', 1800, '30'' × 60''', 'North', false, 40, 2250, 'available', 531, 315, 122, 170),
    (v_l3, 'D-9',  'South', 1800, '30'' × 60''', 'North', false, 40, 2250, 'available', 659, 315, 122, 170),
    (v_l3, 'D-10', 'South', 2160, '36'' × 60''', 'North-East', true, 40, 2500, 'available', 787, 315, 133, 170);

  select id into v_p1 from public.plbk_plots where layout_id = v_l1 and plot_number = '1';
  select id into v_p2 from public.plbk_plots where layout_id = v_l1 and plot_number = '7';
  select id into v_p3 from public.plbk_plots where layout_id = v_l2 and plot_number = 'E-3';
  select id into v_p4 from public.plbk_plots where layout_id = v_l3 and plot_number = 'D-3';

  insert into public.plbk_bookings (booking_ref, layout_id, plot_id, customer_name, customer_phone, customer_email, customer_address, id_proof_last4, token_amount, total_price, notes, status) values
    ('BP-2026-A1042', v_l1, v_p1, 'Rajesh Kumar Sharma',  '+91 98450 22341', 'rajesh.sharma@example.com', 'Indiranagar, Bengaluru', '4821', 100000, 6900000, 'Prefers morning registration slot.', 'confirmed'),
    ('BP-2026-A1049', v_l1, v_p2, 'Priya Venkatesh',      '+91 99001 77412', 'priya.v@example.com',       'HSR Layout, Bengaluru',  '9104', 100000, 5160000, 'Bank loan pre-approved with SBI.',   'confirmed'),
    ('BP-2026-E2011', v_l2, v_p3, 'Karthik Subramanian',  '+91 98401 55890', 'karthik.s@example.com',     'Velachery, Chennai',     '3319',  50000, 3150000, '',                                   'confirmed'),
    ('BP-2026-D3007', v_l3, v_p4, 'Srinivas Reddy',       '+91 98480 41290', 'srinivas.r@example.com',    'Gachibowli, Hyderabad',  '7742',  50000, 3960000, 'Site visit with family on Sunday.',  'confirmed');
end $$;
