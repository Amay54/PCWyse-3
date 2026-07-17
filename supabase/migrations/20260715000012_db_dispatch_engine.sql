-- Update process_dispatch_queue to align with client-side fixes:
-- 1. Expire timed-out offers.
-- 2. Select tp.id instead of just tp.profile_id to write to technician_offers.
-- 3. Insert into technician_offers when dispatching (instead of only notifications).
-- 4. Perform database-side radius expansion matching the steps [10, 20, 30, 40, 50, 75, 100] KM.
-- 5. Support empty supported_brands fallbacks (treat empty supported_brands as matching all brands).

CREATE OR REPLACE FUNCTION public.process_dispatch_queue()
RETURNS void AS $$
DECLARE
  q_row record;
  cust_lat double precision;
  cust_lng double precision;
  tech_record record;
  offer_created boolean;
  title_text text;
  msg_text text;
  current_rad integer;
  radius_steps integer[] := ARRAY[10, 20, 30, 40, 50, 75, 100];
BEGIN
  -- 1. Expire timed-out offers (older than 30s)
  UPDATE public.technician_offers
  SET status = 'Expired', updated_at = timezone('utc'::text, now())
  WHERE status = 'Pending'
    AND expires_at <= timezone('utc'::text, now());

  UPDATE public.delivery_offers
  SET status = 'Expired', updated_at = timezone('utc'::text, now())
  WHERE status = 'Pending'
    AND expires_at <= timezone('utc'::text, now());

  -- 2. Process active dispatch queue rows
  FOR q_row IN 
    SELECT dq.*, rr.brand, rr.model, rr.pickup_address_id, rr.customer_id, rr.search_radius
    FROM public.dispatch_queue dq
    JOIN public.repair_requests rr ON dq.repair_request_id = rr.id
    WHERE dq.processed = false 
      AND rr.technician_id IS NULL
      AND rr.repair_status = 'Submitted'
      AND rr.assignment_status = 'Searching'
  LOOP
    -- If there is already a Pending offer for this repair request, skip it
    IF EXISTS (
      SELECT 1 
      FROM public.technician_offers 
      WHERE repair_request_id = q_row.repair_request_id 
        AND status = 'Pending'
    ) THEN
      CONTINUE;
    END IF;

    -- Fetch customer address coordinates
    SELECT coalesce(latitude, 12.9716), coalesce(longitude, 77.5946)
    INTO cust_lat, cust_lng
    FROM public.customer_addresses
    WHERE id = q_row.pickup_address_id;

    IF cust_lat IS NULL THEN
      cust_lat := 12.9716;
      cust_lng := 77.5946;
    END IF;

    offer_created := false;
    current_rad := q_row.search_radius;

    -- Try matching at current and subsequent radius steps
    FOR r_idx IN 1..cardinality(radius_steps) LOOP
      IF radius_steps[r_idx] >= current_rad THEN
        current_rad := radius_steps[r_idx];

        -- Query candidates at this radius
        SELECT 
          tp.id as tech_profile_id,
          tp.profile_id,
          tp.shop_name,
          public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) as distance,
          (public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) * 0.4) +
          ((5.0 - coalesce(tp.average_rating, 5.0)) * 2.0) +
          (coalesce(tp.completed_repairs, 0) * 1.5) -
          (coalesce(tp.experience_years, 0) * 0.2) as score
        INTO tech_record
        FROM public.technician_profiles tp
        JOIN public.profiles p ON tp.profile_id = p.id
        WHERE p.account_status = 'Active'
          AND p.is_verified = true
          AND tp.availability_status = 'Available'
          AND public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) <= coalesce(tp.service_radius, 10.0)
          AND public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) <= current_rad
          AND (
            cardinality(tp.supported_brands) = 0 OR
            EXISTS (
              SELECT 1 
              FROM unnest(tp.supported_brands) b 
              WHERE lower(b) = lower(q_row.brand)
            )
          )
          AND NOT EXISTS (
            SELECT 1 
            FROM public.technician_offers 
            WHERE repair_request_id = q_row.repair_request_id 
              AND technician_id = tp.id
          )
        ORDER BY score ASC
        LIMIT 1;

        IF tech_record.tech_profile_id IS NOT NULL THEN
          -- Offer found! Insert and break loop
          INSERT INTO public.technician_offers (repair_request_id, technician_id, status, expires_at)
          VALUES (
            q_row.repair_request_id,
            tech_record.tech_profile_id,
            'Pending',
            timezone('utc'::text, now()) + interval '30 seconds'
          );

          -- Update search_radius on repair_requests to match where we found them
          UPDATE public.repair_requests
          SET search_radius = current_rad, updated_at = timezone('utc'::text, now())
          WHERE id = q_row.repair_request_id;

          -- Log history
          INSERT INTO public.repair_status_history (repair_request_id, status, remarks, changed_by)
          VALUES (
            q_row.repair_request_id,
            'Submitted',
            'Repair offer dispatched to technician ' || coalesce(tech_record.shop_name, 'Freelancer') || 
            ' within ' || current_rad || ' KM (Proximity: ' || round(tech_record.distance::numeric, 1) || ' KM). Waiting for acceptance.',
            tech_record.profile_id
          );

          -- Send alert system notification
          title_text := 'New Repair Offer Available';
          msg_text := 'Job Offer: ' || q_row.brand || ' ' || q_row.model || 
                      '. Distance: ' || round(tech_record.distance::numeric, 1) || 
                      ' KM. Response required in 30s. [Repair ID: ' || substring(q_row.repair_request_id::text from 1 for 8) || ']';
          
          INSERT INTO public.notifications (user_id, title, message, notification_type, is_read)
          VALUES (tech_record.profile_id, title_text, msg_text, 'System', false);

          offer_created := true;
          EXIT; -- Exit radius steps loop
        ELSE
          -- No tech found at this step. Expand if possible.
          IF r_idx < cardinality(radius_steps) THEN
            -- Log radius expansion
            INSERT INTO public.repair_status_history (repair_request_id, status, remarks, changed_by)
            VALUES (
              q_row.repair_request_id,
              'Submitted',
              'No technicians available within ' || current_rad || ' KM. Expanding search radius to ' || radius_steps[r_idx + 1] || ' KM.',
              q_row.customer_id
            );
          ELSE
            -- Exceeded 100 KM search radius
            UPDATE public.repair_requests
            SET assignment_status = 'WaitingForManualAssignment', updated_at = timezone('utc'::text, now())
            WHERE id = q_row.repair_request_id;

            UPDATE public.dispatch_queue
            SET processed = true
            WHERE id = q_row.id;

            INSERT INTO public.repair_status_history (repair_request_id, status, remarks, changed_by)
            VALUES (
              q_row.repair_request_id,
              'Submitted',
              'No technicians accepted repair request within the maximum search radius of 100 KM. Assigned to queue for manual intervention.',
              q_row.customer_id
            );
          END IF;
        END IF;
      END IF;
    END LOOP;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Helper trigger to automatically confirm email of new user signups during local integration testing
CREATE OR REPLACE FUNCTION public.auto_confirm_user_email()
RETURNS trigger AS $$
BEGIN
  NEW.email_confirmed_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_auto_confirm_user_email ON auth.users;
CREATE TRIGGER trigger_auto_confirm_user_email
BEFORE INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.auto_confirm_user_email();
