update store.email_templates
set html = replace(html, 'Mubarak! ', 'Congratulations! '), updated_at = now()
where key = 'platform_store_created' and html like '%Mubarak! %';
