--
-- PostgreSQL database dump
--

\restrict 1bDJwlBEaQaD1IrbmV0j05NfbF5KLBjigo83LPi3RQzAcIgkpJpHSc1Cgw7xUXo

-- Dumped from database version 17.12
-- Dumped by pg_dump version 19.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: accept_wastewise_offer(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.accept_wastewise_offer(p_offer_id uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_user_id uuid;
  v_offer record;
  v_material record;
  v_transaction_id uuid;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'You must be logged in.';
  END IF;

  -- Lock the offer.
  SELECT *
  INTO v_offer
  FROM public.offers
  WHERE id = p_offer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Offer not found.';
  END IF;

  -- Lock the material.
  SELECT *
  INTO v_material
  FROM public.materials
  WHERE id = v_offer.material_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Material not found.';
  END IF;

  -- Verify ownership of the actual seller business.
  IF NOT EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.id = v_material.business_id
      AND b.owner_user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'You are not authorised to accept this offer.';
  END IF;

  -- Return existing transaction for an already processed offer.
  SELECT id
  INTO v_transaction_id
  FROM public.transactions
  WHERE offer_id = p_offer_id;

  IF FOUND THEN
    RETURN v_transaction_id;
  END IF;

  -- Only pending offers can create new transactions.
  IF v_offer.status <> 'pending' THEN
    RAISE EXCEPTION 'This offer has already been processed.';
  END IF;

  -- Only active listings can receive a new accepted offer.
  IF v_material.status <> 'active' THEN
    RAISE EXCEPTION 'Material is no longer available.';
  END IF;

  IF v_offer.quantity_kg IS NULL
     OR v_offer.quantity_kg <= 0 THEN
    RAISE EXCEPTION 'Invalid offer quantity.';
  END IF;

  IF v_offer.price_per_kg IS NULL
     OR v_offer.price_per_kg <= 0 THEN
    RAISE EXCEPTION 'Invalid offer price.';
  END IF;

  IF v_offer.quantity_kg > v_material.quantity_kg THEN
    RAISE EXCEPTION 'Offer quantity exceeds available material.';
  END IF;

  -- Accept the offer.
  UPDATE public.offers
  SET status = 'accepted'
  WHERE id = p_offer_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Offer could not be accepted.';
  END IF;

  -- Create transaction using the correct business IDs.
  INSERT INTO public.transactions (
    offer_id,
    material_id,
    seller_business_id,
    buyer_business_id,
    quantity_kg,
    agreed_price_per_kg,
    status,
    commission_rate
  )
  VALUES (
    v_offer.id,
    v_material.id,
    v_material.business_id,
    v_offer.offering_business_id,
    v_offer.quantity_kg,
    v_offer.price_per_kg,
    'confirmed',
    1.00
  )
  RETURNING id INTO v_transaction_id;

  -- Reserve the listing to prevent another offer being accepted.
  UPDATE public.materials
  SET status = 'reserved'
  WHERE id = v_material.id;

  RETURN v_transaction_id;
END;
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', 'New User'),
    coalesce(new.raw_user_meta_data ->> 'role', 'generator')
  );

  return new;
end;
$$;


--
-- Name: notify_new_offer(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_new_offer() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  recipient uuid;
begin
  select created_by into recipient
  from public.materials
  where id = new.material_id;

  if recipient is not null and recipient <> new.submitted_by then
    insert into public.notifications
      (user_id, title, message, notification_type)
    values (
      recipient,
      'New Offer Received',
      'A new offer has been submitted for your material listing.',
      'new_offer'
    );
  end if;

  return new;
end;
$$;


--
-- Name: notify_offer_status(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_offer_status() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if old.status is distinct from new.status
     and new.status in ('accepted', 'rejected') then

    insert into public.notifications
      (user_id, title, message, notification_type)
    values (
      new.submitted_by,
      case
        when new.status = 'accepted' then 'Offer Accepted'
        else 'Offer Rejected'
      end,
      case
        when new.status = 'accepted'
          then 'Your offer has been accepted.'
        else 'Your offer has been rejected.'
      end,
      'offer_status'
    );
  end if;

  return new;
end;
$$;


--
-- Name: notify_transaction_created(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_transaction_created() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.notifications
    (user_id, title, message, notification_type)
  select distinct
    owner_user_id,
    'New Transaction Created',
    'A new material transaction has been confirmed.',
    'transaction'
  from public.businesses
  where id in (new.seller_business_id, new.buyer_business_id)
    and owner_user_id is not null;

  return new;
end;
$$;


--
-- Name: notify_transaction_status(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_transaction_status() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if old.status is distinct from new.status then
    insert into public.notifications
      (user_id, title, message, notification_type)
    select distinct
      owner_user_id,
      'Transaction Status Updated',
      'Your transaction status is now: ' || new.status || '.',
      'transaction_status'
    from public.businesses
    where id in (new.seller_business_id, new.buyer_business_id)
      and owner_user_id is not null;
  end if;

  return new;
end;
$$;


--
-- Name: rls_auto_enable(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


--
-- Name: workflow_emit_notification(uuid, uuid, text, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.workflow_emit_notification(p_user_id uuid, p_business_id uuid, p_event_key text, p_event_id uuid, p_title text, p_message text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_plan_id text;
  v_log_id uuid;
BEGIN
  IF p_user_id IS NULL OR p_business_id IS NULL OR p_event_id IS NULL THEN
    RETURN;
  END IF;

  SELECT bs.plan_id
  INTO v_plan_id
  FROM public.business_subscriptions bs
  WHERE bs.business_id = p_business_id
    AND bs.status IN ('active', 'trialing')
    AND (bs.starts_at IS NULL OR bs.starts_at <= now())
    AND (bs.ends_at IS NULL OR bs.ends_at > now())
  ORDER BY bs.created_at DESC
  LIMIT 1;

  IF v_plan_id IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.plan_features pf
    WHERE pf.plan_id = v_plan_id
      AND pf.feature_key = 'workflow_automation'
      AND pf.is_enabled = true
  ) THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.workflow_rules wr
    WHERE wr.user_id = p_user_id
      AND wr.business_id = p_business_id
      AND wr.event_key = p_event_key
      AND wr.enabled = true
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.workflow_automation_logs (
    user_id,
    business_id,
    event_key,
    event_id
  )
  VALUES (
    p_user_id,
    p_business_id,
    p_event_key,
    p_event_id
  )
  ON CONFLICT (user_id, business_id, event_key, event_id)
  DO NOTHING
  RETURNING id INTO v_log_id;

  IF v_log_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (
    user_id,
    title,
    message,
    notification_type,
    is_read
  )
  VALUES (
    p_user_id,
    p_title,
    p_message,
    'workflow',
    false
  );
END;
$$;


--
-- Name: workflow_handle_offer_event(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.workflow_handle_offer_event() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_seller_business_id uuid;
  v_seller_user_id uuid;
  v_buyer_user_id uuid;
  v_material_name text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status IS DISTINCT FROM 'pending' THEN
      RETURN NEW;
    END IF;

    SELECT
      m.business_id,
      b.owner_user_id,
      m.material_name
    INTO
      v_seller_business_id,
      v_seller_user_id,
      v_material_name
    FROM public.materials m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.id = NEW.material_id;

    IF v_seller_user_id IS NOT NULL THEN
      PERFORM public.workflow_emit_notification(
        v_seller_user_id,
        v_seller_business_id,
        'offer_received',
        NEW.id,
        'New offer received',
        'Your listing "' || COALESCE(v_material_name, 'material') ||
        '" has received a new offer.'
      );
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.status IS DISTINCT FROM NEW.status
     AND NEW.status IN ('accepted', 'rejected') THEN

    SELECT
      m.business_id,
      seller.owner_user_id,
      m.material_name,
      buyer.owner_user_id
    INTO
      v_seller_business_id,
      v_seller_user_id,
      v_material_name,
      v_buyer_user_id
    FROM public.materials m
    JOIN public.businesses seller ON seller.id = m.business_id
    JOIN public.businesses buyer ON buyer.id = NEW.offering_business_id
    WHERE m.id = NEW.material_id;

    IF NEW.status = 'accepted' THEN
      IF v_buyer_user_id IS NOT NULL THEN
        PERFORM public.workflow_emit_notification(
          v_buyer_user_id,
          NEW.offering_business_id,
          'offer_accepted',
          NEW.id,
          'Your offer was accepted',
          'Your offer for "' || COALESCE(v_material_name, 'material') ||
          '" has been accepted.'
        );
      END IF;

      IF v_seller_user_id IS NOT NULL THEN
        PERFORM public.workflow_emit_notification(
          v_seller_user_id,
          v_seller_business_id,
          'offer_accepted',
          NEW.id,
          'Offer accepted',
          'An offer for "' || COALESCE(v_material_name, 'material') ||
          '" has been accepted and a transaction has been created.'
        );
      END IF;

    ELSIF NEW.status = 'rejected' THEN
      IF v_buyer_user_id IS NOT NULL THEN
        PERFORM public.workflow_emit_notification(
          v_buyer_user_id,
          NEW.offering_business_id,
          'offer_rejected',
          NEW.id,
          'Your offer was rejected',
          'Your offer for "' || COALESCE(v_material_name, 'material') ||
          '" was rejected.'
        );
      END IF;

      IF v_seller_user_id IS NOT NULL THEN
        PERFORM public.workflow_emit_notification(
          v_seller_user_id,
          v_seller_business_id,
          'offer_rejected',
          NEW.id,
          'Offer rejected',
          'An offer for "' || COALESCE(v_material_name, 'material') ||
          '" was rejected.'
        );
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: workflow_handle_payment_event(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.workflow_handle_payment_event() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_seller_user_id uuid;
  v_buyer_user_id uuid;
BEGIN
  IF NEW.payment_status IS DISTINCT FROM 'success' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.payment_status IS NOT DISTINCT FROM NEW.payment_status THEN
    RETURN NEW;
  END IF;

  SELECT owner_user_id
  INTO v_seller_user_id
  FROM public.businesses
  WHERE id = NEW.seller_business_id;

  SELECT owner_user_id
  INTO v_buyer_user_id
  FROM public.businesses
  WHERE id = NEW.buyer_business_id;

  IF v_buyer_user_id IS NOT NULL THEN
    PERFORM public.workflow_emit_notification(
      v_buyer_user_id,
      NEW.buyer_business_id,
      'payment_success',
      NEW.id,
      'Payment successful',
      'Payment for transaction ' || NEW.id::text ||
      ' has been successfully verified.'
    );
  END IF;

  IF v_seller_user_id IS NOT NULL THEN
    PERFORM public.workflow_emit_notification(
      v_seller_user_id,
      NEW.seller_business_id,
      'payment_success',
      NEW.id,
      'Payment received',
      'Payment for transaction ' || NEW.id::text ||
      ' has been successfully verified.'
    );
  END IF;

  RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: business_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.business_subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    business_id uuid NOT NULL,
    plan_id text DEFAULT 'free'::text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    starts_at timestamp with time zone DEFAULT now() NOT NULL,
    ends_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT business_subscriptions_status_check CHECK ((status = ANY (ARRAY['active'::text, 'trialing'::text, 'cancelled'::text, 'expired'::text])))
);


--
-- Name: businesses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.businesses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_user_id uuid NOT NULL,
    business_name text NOT NULL,
    business_type text NOT NULL,
    gst_number text,
    city text,
    state text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT businesses_business_type_check CHECK ((business_type = ANY (ARRAY['generator'::text, 'recycler'::text, 'buyer'::text])))
);


--
-- Name: materials; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.materials (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    business_id uuid NOT NULL,
    created_by uuid NOT NULL,
    listing_type text NOT NULL,
    material_name text NOT NULL,
    polymer_type text NOT NULL,
    quantity_kg numeric NOT NULL,
    quality text,
    city text,
    state text,
    available_from date,
    indicative_price_per_kg numeric,
    status text DEFAULT 'active'::text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT materials_listing_type_check CHECK ((listing_type = ANY (ARRAY['waste'::text, 'recovered_material'::text]))),
    CONSTRAINT materials_quantity_kg_check CHECK ((quantity_kg > (0)::numeric)),
    CONSTRAINT materials_status_check CHECK ((status = ANY (ARRAY['active'::text, 'reserved'::text, 'closed'::text])))
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    notification_type text NOT NULL,
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: offers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.offers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    material_id uuid NOT NULL,
    offering_business_id uuid NOT NULL,
    submitted_by uuid NOT NULL,
    quantity_kg numeric NOT NULL,
    price_per_kg numeric NOT NULL,
    message text,
    status text DEFAULT 'pending'::text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT offers_price_per_kg_check CHECK ((price_per_kg >= (0)::numeric)),
    CONSTRAINT offers_quantity_kg_check CHECK ((quantity_kg > (0)::numeric)),
    CONSTRAINT offers_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'rejected'::text, 'withdrawn'::text])))
);


--
-- Name: plan_features; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plan_features (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    plan_id text NOT NULL,
    feature_key text NOT NULL,
    is_enabled boolean DEFAULT false NOT NULL,
    usage_limit integer
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    full_name text NOT NULL,
    role text NOT NULL,
    phone text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT profiles_role_check CHECK ((role = ANY (ARRAY['generator'::text, 'recycler'::text, 'buyer'::text])))
);


--
-- Name: recycler_capabilities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.recycler_capabilities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    business_id uuid NOT NULL,
    supported_polymers text[] DEFAULT '{}'::text[] NOT NULL,
    monthly_capacity_kg numeric DEFAULT 0,
    processing_methods text[],
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: subscription_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscription_plans (
    id text NOT NULL,
    name text NOT NULL,
    description text,
    monthly_price numeric(10,2) DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.transactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    offer_id uuid NOT NULL,
    material_id uuid NOT NULL,
    seller_business_id uuid NOT NULL,
    buyer_business_id uuid NOT NULL,
    quantity_kg numeric NOT NULL,
    agreed_price_per_kg numeric NOT NULL,
    status text DEFAULT 'confirmed'::text,
    created_at timestamp with time zone DEFAULT now(),
    commission_rate numeric(5,2) DEFAULT 1.00 NOT NULL,
    total_amount numeric(14,2) GENERATED ALWAYS AS (round((quantity_kg * agreed_price_per_kg), 2)) STORED,
    commission_amount numeric(14,2) GENERATED ALWAYS AS (round((((quantity_kg * agreed_price_per_kg) * commission_rate) / (100)::numeric), 2)) STORED,
    seller_net_amount numeric(14,2) GENERATED ALWAYS AS (round(((quantity_kg * agreed_price_per_kg) - (((quantity_kg * agreed_price_per_kg) * commission_rate) / (100)::numeric)), 2)) STORED,
    payment_status text DEFAULT 'not_started'::text NOT NULL,
    cashfree_order_id text,
    cashfree_payment_id text,
    payment_verified_at timestamp with time zone,
    CONSTRAINT transactions_commission_rate_check CHECK ((commission_rate = 1.00)),
    CONSTRAINT transactions_payment_status_check CHECK ((payment_status = ANY (ARRAY['not_started'::text, 'pending'::text, 'success'::text, 'failed'::text]))),
    CONSTRAINT transactions_quantity_kg_check CHECK ((quantity_kg > (0)::numeric)),
    CONSTRAINT transactions_status_check CHECK ((status = ANY (ARRAY['confirmed'::text, 'pickup_scheduled'::text, 'in_transit'::text, 'completed'::text, 'cancelled'::text])))
);


--
-- Name: weather_monitored_locations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.weather_monitored_locations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    business_id uuid,
    location_name text NOT NULL,
    city text NOT NULL,
    state text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: workflow_automation_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workflow_automation_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    business_id uuid NOT NULL,
    event_key text NOT NULL,
    event_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: workflow_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workflow_rules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    business_id uuid NOT NULL,
    event_key text NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT workflow_rules_event_key_check CHECK ((event_key = ANY (ARRAY['offer_received'::text, 'offer_accepted'::text, 'offer_rejected'::text, 'payment_success'::text])))
);


--
-- Name: business_subscriptions business_subscriptions_business_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_subscriptions
    ADD CONSTRAINT business_subscriptions_business_id_key UNIQUE (business_id);


--
-- Name: business_subscriptions business_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_subscriptions
    ADD CONSTRAINT business_subscriptions_pkey PRIMARY KEY (id);


--
-- Name: businesses businesses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.businesses
    ADD CONSTRAINT businesses_pkey PRIMARY KEY (id);


--
-- Name: materials materials_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.materials
    ADD CONSTRAINT materials_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: offers offers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.offers
    ADD CONSTRAINT offers_pkey PRIMARY KEY (id);


--
-- Name: plan_features plan_features_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plan_features
    ADD CONSTRAINT plan_features_pkey PRIMARY KEY (id);


--
-- Name: plan_features plan_features_plan_id_feature_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plan_features
    ADD CONSTRAINT plan_features_plan_id_feature_key_key UNIQUE (plan_id, feature_key);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: recycler_capabilities recycler_capabilities_business_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recycler_capabilities
    ADD CONSTRAINT recycler_capabilities_business_id_key UNIQUE (business_id);


--
-- Name: recycler_capabilities recycler_capabilities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recycler_capabilities
    ADD CONSTRAINT recycler_capabilities_pkey PRIMARY KEY (id);


--
-- Name: subscription_plans subscription_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscription_plans
    ADD CONSTRAINT subscription_plans_pkey PRIMARY KEY (id);


--
-- Name: transactions transactions_offer_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_offer_id_key UNIQUE (offer_id);


--
-- Name: transactions transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_pkey PRIMARY KEY (id);


--
-- Name: weather_monitored_locations weather_location_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weather_monitored_locations
    ADD CONSTRAINT weather_location_unique UNIQUE (user_id, location_name, city, state);


--
-- Name: weather_monitored_locations weather_monitored_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weather_monitored_locations
    ADD CONSTRAINT weather_monitored_locations_pkey PRIMARY KEY (id);


--
-- Name: workflow_automation_logs workflow_automation_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_automation_logs
    ADD CONSTRAINT workflow_automation_logs_pkey PRIMARY KEY (id);


--
-- Name: workflow_automation_logs workflow_automation_logs_user_id_business_id_event_key_even_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_automation_logs
    ADD CONSTRAINT workflow_automation_logs_user_id_business_id_event_key_even_key UNIQUE (user_id, business_id, event_key, event_id);


--
-- Name: workflow_rules workflow_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_rules
    ADD CONSTRAINT workflow_rules_pkey PRIMARY KEY (id);


--
-- Name: workflow_rules workflow_rules_user_id_business_id_event_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_rules
    ADD CONSTRAINT workflow_rules_user_id_business_id_event_key_key UNIQUE (user_id, business_id, event_key);


--
-- Name: idx_materials_business; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_materials_business ON public.materials USING btree (business_id);


--
-- Name: idx_materials_polymer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_materials_polymer ON public.materials USING btree (polymer_type);


--
-- Name: idx_materials_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_materials_status ON public.materials USING btree (status);


--
-- Name: idx_notifications_user_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_user_created ON public.notifications USING btree (user_id, created_at DESC);


--
-- Name: idx_offers_material; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_offers_material ON public.offers USING btree (material_id);


--
-- Name: idx_transactions_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_transactions_status ON public.transactions USING btree (status);


--
-- Name: idx_weather_locations_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_weather_locations_user ON public.weather_monitored_locations USING btree (user_id);


--
-- Name: transactions_cashfree_order_id_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX transactions_cashfree_order_id_unique ON public.transactions USING btree (cashfree_order_id) WHERE (cashfree_order_id IS NOT NULL);


--
-- Name: offers trigger_notify_new_offer; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_notify_new_offer AFTER INSERT ON public.offers FOR EACH ROW EXECUTE FUNCTION public.notify_new_offer();


--
-- Name: offers trigger_notify_offer_status; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_notify_offer_status AFTER UPDATE OF status ON public.offers FOR EACH ROW EXECUTE FUNCTION public.notify_offer_status();


--
-- Name: transactions trigger_notify_transaction_created; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_notify_transaction_created AFTER INSERT ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.notify_transaction_created();


--
-- Name: transactions trigger_notify_transaction_status; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_notify_transaction_status AFTER UPDATE OF status ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.notify_transaction_status();


--
-- Name: offers workflow_offer_events; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER workflow_offer_events AFTER INSERT OR UPDATE OF status ON public.offers FOR EACH ROW EXECUTE FUNCTION public.workflow_handle_offer_event();


--
-- Name: transactions workflow_payment_events; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER workflow_payment_events AFTER INSERT OR UPDATE OF payment_status ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.workflow_handle_payment_event();


--
-- Name: business_subscriptions business_subscriptions_business_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_subscriptions
    ADD CONSTRAINT business_subscriptions_business_id_fkey FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE;


--
-- Name: business_subscriptions business_subscriptions_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_subscriptions
    ADD CONSTRAINT business_subscriptions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.subscription_plans(id);


--
-- Name: businesses businesses_owner_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.businesses
    ADD CONSTRAINT businesses_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES public.profiles(id);


--
-- Name: materials materials_business_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.materials
    ADD CONSTRAINT materials_business_id_fkey FOREIGN KEY (business_id) REFERENCES public.businesses(id);


--
-- Name: materials materials_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.materials
    ADD CONSTRAINT materials_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: offers offers_material_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.offers
    ADD CONSTRAINT offers_material_id_fkey FOREIGN KEY (material_id) REFERENCES public.materials(id);


--
-- Name: offers offers_offering_business_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.offers
    ADD CONSTRAINT offers_offering_business_id_fkey FOREIGN KEY (offering_business_id) REFERENCES public.businesses(id);


--
-- Name: offers offers_submitted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.offers
    ADD CONSTRAINT offers_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES public.profiles(id);


--
-- Name: plan_features plan_features_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plan_features
    ADD CONSTRAINT plan_features_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.subscription_plans(id) ON DELETE CASCADE;


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: recycler_capabilities recycler_capabilities_business_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recycler_capabilities
    ADD CONSTRAINT recycler_capabilities_business_id_fkey FOREIGN KEY (business_id) REFERENCES public.businesses(id);


--
-- Name: transactions transactions_buyer_business_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_buyer_business_id_fkey FOREIGN KEY (buyer_business_id) REFERENCES public.businesses(id);


--
-- Name: transactions transactions_material_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_material_id_fkey FOREIGN KEY (material_id) REFERENCES public.materials(id);


--
-- Name: transactions transactions_offer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_offer_id_fkey FOREIGN KEY (offer_id) REFERENCES public.offers(id);


--
-- Name: transactions transactions_seller_business_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_seller_business_id_fkey FOREIGN KEY (seller_business_id) REFERENCES public.businesses(id);


--
-- Name: weather_monitored_locations weather_monitored_locations_business_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weather_monitored_locations
    ADD CONSTRAINT weather_monitored_locations_business_id_fkey FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE;


--
-- Name: weather_monitored_locations weather_monitored_locations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weather_monitored_locations
    ADD CONSTRAINT weather_monitored_locations_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: workflow_rules workflow_rules_business_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_rules
    ADD CONSTRAINT workflow_rules_business_id_fkey FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE;


--
-- Name: workflow_rules workflow_rules_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_rules
    ADD CONSTRAINT workflow_rules_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: businesses Authenticated users can discover businesses; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can discover businesses" ON public.businesses FOR SELECT TO authenticated USING (true);


--
-- Name: plan_features Authenticated users can view plan features; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view plan features" ON public.plan_features FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.subscription_plans p
  WHERE ((p.id = plan_features.plan_id) AND (p.is_active = true)))));


--
-- Name: subscription_plans Authenticated users can view plans; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view plans" ON public.subscription_plans FOR SELECT TO authenticated USING ((is_active = true));


--
-- Name: business_subscriptions Business owners can create subscriptions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Business owners can create subscriptions" ON public.business_subscriptions FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = business_subscriptions.business_id) AND (b.owner_user_id = auth.uid())))));


--
-- Name: business_subscriptions Business owners can update subscriptions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Business owners can update subscriptions" ON public.business_subscriptions FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = business_subscriptions.business_id) AND (b.owner_user_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = business_subscriptions.business_id) AND (b.owner_user_id = auth.uid())))));


--
-- Name: business_subscriptions Business owners can view subscriptions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Business owners can view subscriptions" ON public.business_subscriptions FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = business_subscriptions.business_id) AND (b.owner_user_id = auth.uid())))));


--
-- Name: materials Businesses can create compatible listings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Businesses can create compatible listings" ON public.materials FOR INSERT TO authenticated WITH CHECK (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = materials.business_id) AND (b.owner_user_id = auth.uid()) AND (((materials.listing_type = 'waste'::text) AND (b.business_type = 'generator'::text)) OR ((materials.listing_type = 'recovered_material'::text) AND (b.business_type = 'recycler'::text))))))));


--
-- Name: offers Generators can update offers on their listings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Generators can update offers on their listings" ON public.offers FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.materials
  WHERE ((materials.id = offers.material_id) AND (materials.created_by = ( SELECT auth.uid() AS uid)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.materials
  WHERE ((materials.id = offers.material_id) AND (materials.created_by = ( SELECT auth.uid() AS uid))))));


--
-- Name: offers Generators can view incoming offers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Generators can view incoming offers" ON public.offers FOR SELECT TO authenticated USING (((submitted_by = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM public.materials
  WHERE ((materials.id = offers.material_id) AND (materials.created_by = ( SELECT auth.uid() AS uid)))))));


--
-- Name: businesses Owners can delete their own business; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can delete their own business" ON public.businesses FOR DELETE TO authenticated USING ((owner_user_id = auth.uid()));


--
-- Name: materials Owners can delete their own listings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can delete their own listings" ON public.materials FOR DELETE TO authenticated USING ((created_by = auth.uid()));


--
-- Name: businesses Owners can update their own business; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can update their own business" ON public.businesses FOR UPDATE TO authenticated USING ((owner_user_id = auth.uid())) WITH CHECK ((owner_user_id = auth.uid()));


--
-- Name: materials Owners can update their own listings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can update their own listings" ON public.materials FOR UPDATE TO authenticated USING ((created_by = auth.uid())) WITH CHECK ((created_by = auth.uid()));


--
-- Name: transactions Participants can update transactions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Participants can update transactions" ON public.transactions FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.owner_user_id = auth.uid()) AND ((b.id = transactions.seller_business_id) OR (b.id = transactions.buyer_business_id)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.owner_user_id = auth.uid()) AND ((b.id = transactions.seller_business_id) OR (b.id = transactions.buyer_business_id))))));


--
-- Name: offers Participants can view relevant offers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Participants can view relevant offers" ON public.offers FOR SELECT TO authenticated USING (((submitted_by = auth.uid()) OR (EXISTS ( SELECT 1
   FROM public.materials m
  WHERE ((m.id = offers.material_id) AND (m.created_by = auth.uid()))))));


--
-- Name: transactions Participants can view transactions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Participants can view transactions" ON public.transactions FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.owner_user_id = auth.uid()) AND ((b.id = transactions.seller_business_id) OR (b.id = transactions.buyer_business_id))))));


--
-- Name: offers Recyclers and buyers can submit offers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Recyclers and buyers can submit offers" ON public.offers FOR INSERT TO authenticated WITH CHECK (((submitted_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = offers.offering_business_id) AND (b.owner_user_id = auth.uid()) AND (b.business_type = ANY (ARRAY['recycler'::text, 'buyer'::text])))))));


--
-- Name: recycler_capabilities Recyclers can add their capabilities; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Recyclers can add their capabilities" ON public.recycler_capabilities FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = recycler_capabilities.business_id) AND (b.owner_user_id = auth.uid()) AND (b.business_type = 'recycler'::text)))));


--
-- Name: recycler_capabilities Recyclers can update their capabilities; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Recyclers can update their capabilities" ON public.recycler_capabilities FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = recycler_capabilities.business_id) AND (b.owner_user_id = auth.uid()) AND (b.business_type = 'recycler'::text))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = recycler_capabilities.business_id) AND (b.owner_user_id = auth.uid()) AND (b.business_type = 'recycler'::text)))));


--
-- Name: transactions Transaction participants can view their transactions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Transaction participants can view their transactions" ON public.transactions FOR SELECT TO authenticated USING (((EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = transactions.seller_business_id) AND (b.owner_user_id = auth.uid())))) OR (EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = transactions.buyer_business_id) AND (b.owner_user_id = auth.uid()))))));


--
-- Name: weather_monitored_locations Users can add own weather locations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can add own weather locations" ON public.weather_monitored_locations FOR INSERT TO authenticated WITH CHECK ((auth.uid() = user_id));


--
-- Name: businesses Users can create their own business; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can create their own business" ON public.businesses FOR INSERT TO authenticated WITH CHECK (((owner_user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = businesses.business_type))))));


--
-- Name: profiles Users can create their own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can create their own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (((id = auth.uid()) AND (role = ANY (ARRAY['generator'::text, 'recycler'::text, 'buyer'::text]))));


--
-- Name: weather_monitored_locations Users can delete own weather locations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can delete own weather locations" ON public.weather_monitored_locations FOR DELETE TO authenticated USING ((auth.uid() = user_id));


--
-- Name: workflow_rules Users can delete own workflow rules; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can delete own workflow rules" ON public.workflow_rules FOR DELETE TO authenticated USING ((auth.uid() = user_id));


--
-- Name: materials Users can discover active materials; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can discover active materials" ON public.materials FOR SELECT TO authenticated USING (((status = 'active'::text) OR (created_by = auth.uid())));


--
-- Name: recycler_capabilities Users can discover recycler capabilities; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can discover recycler capabilities" ON public.recycler_capabilities FOR SELECT TO authenticated USING (true);


--
-- Name: workflow_rules Users can insert own workflow rules; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can insert own workflow rules" ON public.workflow_rules FOR INSERT TO authenticated WITH CHECK (((auth.uid() = user_id) AND (EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = workflow_rules.business_id) AND (b.owner_user_id = auth.uid()))))));


--
-- Name: weather_monitored_locations Users can update own weather locations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own weather locations" ON public.weather_monitored_locations FOR UPDATE TO authenticated USING ((auth.uid() = user_id)) WITH CHECK ((auth.uid() = user_id));


--
-- Name: workflow_rules Users can update own workflow rules; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own workflow rules" ON public.workflow_rules FOR UPDATE TO authenticated USING ((auth.uid() = user_id)) WITH CHECK (((auth.uid() = user_id) AND (EXISTS ( SELECT 1
   FROM public.businesses b
  WHERE ((b.id = workflow_rules.business_id) AND (b.owner_user_id = auth.uid()))))));


--
-- Name: notifications Users can update their notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update their notifications" ON public.notifications FOR UPDATE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));


--
-- Name: weather_monitored_locations Users can view own weather locations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view own weather locations" ON public.weather_monitored_locations FOR SELECT TO authenticated USING ((auth.uid() = user_id));


--
-- Name: workflow_rules Users can view own workflow rules; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view own workflow rules" ON public.workflow_rules FOR SELECT TO authenticated USING ((auth.uid() = user_id));


--
-- Name: notifications Users can view their notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their notifications" ON public.notifications FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));


--
-- Name: profiles Users can view their own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own profile" ON public.profiles FOR SELECT TO authenticated USING ((id = auth.uid()));


--
-- Name: business_subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.business_subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: businesses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

--
-- Name: materials; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;

--
-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: offers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;

--
-- Name: plan_features; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plan_features ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: recycler_capabilities; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.recycler_capabilities ENABLE ROW LEVEL SECURITY;

--
-- Name: subscription_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: transactions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

--
-- Name: weather_monitored_locations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.weather_monitored_locations ENABLE ROW LEVEL SECURITY;

--
-- Name: workflow_automation_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workflow_automation_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: workflow_rules; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workflow_rules ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

\unrestrict 1bDJwlBEaQaD1IrbmV0j05NfbF5KLBjigo83LPi3RQzAcIgkpJpHSc1Cgw7xUXo

