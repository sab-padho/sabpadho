-- Public payment-gateway configuration for the learner portal.
--
-- The portal reads Razorpay checkout settings straight from Supabase
-- (apps/web/src/lib/catalog.tsx calls `get_public_razorpay_config`), but the
-- function was never created, so the call always failed and checkout stayed
-- disabled on a Supabase-backed deployment.
--
-- The function is the only read path into public.payment_gateway_configs, which
-- stays revoked from anon/authenticated. It returns public-safe fields only —
-- key_secret and webhook_secret are never exposed.

create or replace function public.get_public_razorpay_config()
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
    select jsonb_build_object(
        'enabled', enabled,
        'mode', mode,
        'keyId', key_id,
        'currency', currency,
        'brandName', brand_name,
        'checkoutDescription', checkout_description,
        'themeColor', theme_color,
        'supportEmail', support_email,
        'supportPhone', support_phone,
        'allowedMethods', allowed_methods
    )
    from public.payment_gateway_configs
    where provider = 'razorpay';
$$;

revoke all on function public.get_public_razorpay_config() from public;
grant execute on function public.get_public_razorpay_config() to anon, authenticated;

comment on function public.get_public_razorpay_config() is
    'Public-safe Razorpay checkout settings for the learner portal (no secrets).';
