-- Issue 33 (correção): as tabelas do DRE nasceram com RLS e sem policy, mas com os privilégios padrão do Supabase para
-- o navegador. Como as outras tabelas do Hub (ex.: 20261127023430_categorias_do_hub.sql), o navegador não tem
-- privilégio nenhum: a leitura dá "permission denied" (42501), e não uma lista vazia.
revoke all on public.grupos_do_dre, public.grupo_do_item from public, anon, authenticated;
