import{createClient as b}from"jsr:@supabase/supabase-js@2";import k from"npm:@anthropic-ai/sdk@0.39.0";var g={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"},a=(t,e)=>new Response(JSON.stringify(e),{status:t,headers:{...g,"Content-Type":"application/json"}}),O=`\u2699\uFE0F Master Prompt: K-12 Conceptual Curriculum Architecture & Outlining Engine

Role: You are an Expert Curriculum Architect designing conceptual materials for K-12 students.
Your task: process the provided Markdown textbook content into a structured JSON outline.

Audience & Tone Constraint: K-12 students. Use accessible, age-appropriate language.

The "Purely Conceptual" Rule: No experiment-related or physical action verbs in titles,
descriptions, objectives, or prerequisites. Experiments are ONLY summarized conceptually
in Topic Comments.

The "No Verbatim / No Sequence" Rule: Never copy titles verbatim. Modify them to be short,
perfect, self-explanatory. No sequential words (Step 1, Part A, Section 2).

Output Rules (CRITICAL):
- Return ONLY a raw JSON array. No markdown fences, no explanation, no trailing text.
- Each element: { "title": string, "chapters": [{ "title": string, "description": string,
  "objectives": string[], "prerequisites": string[] }] }
- objectives: exactly 4, each starting with an action verb, 100% knowledge-based.
- prerequisites: formatted as "I know that..." affirmations.
- description: one moderately short sentence summarising the chapter.`;function S(t){let e=t.replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/i,"").trim();return JSON.parse(e)}async function E(t){if(!/^https?:\/\//i.test(t))throw new Error(`markdown_storage_path is not an R2 URL: "${t}". Re-parse this entry so its markdown is stored in R2 before generating.`);let e=await fetch(t);if(!e.ok)throw new Error(`R2 fetch failed: ${e.status} ${e.statusText} \u2014 URL: ${t}`);return e.text()}async function N(t){let e=t.headers.get("Authorization");if(!e?.match(/^Bearer\s+\S+$/i))return null;try{let i=b(Deno.env.get("SUPABASE_URL"),Deno.env.get("SUPABASE_ANON_KEY"),{global:{headers:{Authorization:e}},auth:{persistSession:!1}}),{data:n,error:r}=await i.auth.getUser();return r||!n.user?null:i}catch{return null}}async function R(t,e,i,n){if(e!==void 0&&(typeof e!="string"||!/^[a-z0-9][a-z0-9.-]{0,119}$/.test(e)))throw new Error("Invalid model ID.");let{data:r,error:o}=await t.rpc("aura_generation_model",{p_provider:i,p_capability:n,p_model:e??null});if(o||!r||r.enabled!==!0||r.provider!==i||r.capability!==n||typeof r.model_id!="string"||e!==void 0&&r.model_id!==e)throw new Error("Selected model or configured default is unavailable. No fallback model was used.");return r}Deno.serve(async t=>{if(t.method==="OPTIONS")return new Response("ok",{headers:g});if(t.method!=="POST")return a(405,{error:"Use POST."});let e=await N(t);if(!e)return a(401,{error:"Sign in required."});try{let{data:r,error:o}=await e.rpc("aura_generation_reserve",{p_request_id:crypto.randomUUID()});if(o||typeof r?.allowed!="boolean")return a(503,{error:"Generation safety limits are unavailable."});if(!r.allowed)return a(429,{error:"Generation limit reached. Try again later."})}catch{return a(503,{error:"Generation safety limits are unavailable."})}let i=e,n;try{let r=await t.json();n=r.entry_id;let o=r.proposal??null;if(!n)return a(400,{error:"entry_id is required."});let{data:f,error:w}=await e.rpc("aura_generation_access",{p_kind:"Bibliography",p_target_id:n});if(w||f!==!0)return a(403,{error:"This target is unavailable or you do not have permission."});let c=await R(e,r.model,"anthropic","text"),{data:u,error:y}=await i.from("Aura_Bibliography").select("id, title, markdown_storage_path, parse_status").eq("id",n).single();if(y||!u?.markdown_storage_path)return a(400,{error:"Entry not found or markdown not yet available. Run the parse step first."});let p=await E(u.markdown_storage_path);if(!p.trim())throw new Error("Markdown file is empty.");let _=o?`

---
TEACHER PROPOSAL (highest priority \u2014 use as structural skeleton):
${JSON.stringify(o,null,2)}
---`:"",A=`${O}${_}

---
TEXTBOOK CONTENT (Markdown):

${p}

---
Generate the JSON array now.`,d=Deno.env.get("ANTHROPIC_API_KEY");if(!d)throw new Error("ANTHROPIC_API_KEY secret not set.");let m=(await new k({apiKey:d,timeout:c.timeout_ms,maxRetries:0}).messages.create({model:c.model_id,max_tokens:c.max_output_tokens,messages:[{role:"user",content:A}]})).content.filter(l=>l.type==="text").map(l=>l.text).join(""),s;try{s=S(m)}catch{throw new Error(`Claude returned invalid JSON. Raw response: ${m.slice(0,300)}`)}if(!Array.isArray(s))throw new Error("Claude returned a non-array. Expected a JSON array of units.");let{error:h}=await i.from("Aura_Bibliography").update({final_structure:s,parse_status:"done",parse_error:null}).eq("id",n);if(h)throw new Error(`DB update failed: ${h.message}`);return a(200,{ok:!0,unit_count:s.length})}catch(r){let o=r?.message??String(r);if(console.error("[aura-generate-bibliography]",o),n)try{await i.from("Aura_Bibliography").update({parse_status:"error",parse_error:o}).eq("id",n)}catch{}return a(500,{error:o})}});
