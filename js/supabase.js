import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://btybjedayuwmlazzzqhs.supabase.co";
const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_lA_mZmqBvkd9ROp0tTVClQ_05oAvYaJ";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export { supabase };
