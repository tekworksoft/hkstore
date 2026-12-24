update store.platform_settings
set value = value
  || jsonb_build_object('name', 'StoreKholo')
  || case when value->>'supportEmail' is null or value->>'supportEmail' like '%hkstore.men' then jsonb_build_object('supportEmail', 'support@storekholo.pk') else '{}'::jsonb end
  || case when value->>'tagline' is null or value->>'tagline' = 'Launch your online store in minutes.' then jsonb_build_object('tagline', 'Apna online store kholo, minutes mein.') else '{}'::jsonb end
where key = 'platform' and coalesce(value->>'name', 'HK Store') = 'HK Store';
