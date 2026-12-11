import{createClient as c}from"jsr:@supabase/supabase-js@2";import{GoogleGenAI as u}from"npm:@google/genai@1";var l={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"},a=(e,t)=>new Response(JSON.stringify(t),{status:e,headers:{...l,"Content-Type":"application/json"}});function d(e){let t=[e.className,e.grade?`Grade ${e.grade}`:null].filter(Boolean).join(" \u2013 ")||"K-12 students";return`You are an Expert Curriculum Architect designing conceptual materials for K-12 students.

\u2500\u2500\u2500 CLASS CONTEXT \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
Audience  : ${t}
Subject   : ${e.subjectName}
Chapter   : ${e.chapterTitle}

\u2500\u2500\u2500 CHAPTER CONTENT \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
${e.topicBlocks}

\u2500\u2500\u2500 YOUR TASK \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
Produce a structured pedagogical outline for the chapter above.

1. DESCRIPTION
   Write 2-3 sentences that introduce the chapter to a ${t} student.
   Be engaging, concise, and completely free of jargon or physical-task language.
   Focus only on what students will UNDERSTAND, not what they will DO physically.

2. OBJECTIVES \u2014 The Rule of 4
   Write EXACTLY four knowledge-based objectives derived from the topics above.
   Each objective MUST:
   \u2022 Start with a cognitive verb: Explain, Describe, Identify, Distinguish,
     Compare, Summarise, Define, Recognise, State, or Classify.
   \u2022 Be measurable, specific, and drawn directly from the chapter content.
   \u2022 Use simple, age-appropriate language suited to ${t}.
   \u2022 Be purely conceptual \u2014 never reference physical actions, tools, experiments,
     or lab tasks (do NOT use: dissect, measure, observe with a microscope,
     build, perform, handle, or any similar hands-on verb).
   Example: "Identify the male and female parts of a flowering plant."

3. PREREQUISITES \u2014 Affirmation Style
   Write 3\u20135 foundational concepts the student needs BEFORE this chapter.
   Each prerequisite MUST:
   \u2022 Begin with "I know" (first-person, confidence-building).
   \u2022 Reference a single, simpler concept that directly underpins this chapter.
   \u2022 Be stated positively and concisely.
   \u2022 Be purely conceptual \u2014 no physical prerequisites.
   Example: "I know that flowering plants have different parts."

\u2500\u2500\u2500 OUTPUT FORMAT \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
Return ONLY a single-line valid JSON object \u2014 no markdown fences, no extra text:
{"description":"\u2026","objectives":["\u2026","\u2026","\u2026","\u2026"],"prerequisites":["I know\u2026","I know\u2026","I know\u2026"]}

\u2500\u2500\u2500 ABSOLUTE RULES \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
\u2022 Exactly 4 objectives \u2014 no more, no fewer.
\u2022 3 to 5 prerequisites.
\u2022 No physical/lab/experiment language anywhere (description, objectives, or prerequisites).
\u2022 All text age-appropriate for ${t}.
\u2022 Output only the JSON object. Nothing else.`}function p(e){return!e||!Array.isArray(e.topics)?"":e.topics.map(r=>{let i=(r.data??[]).filter(o=>o.content?.trim()||o.comment?.trim());if(!r.title?.trim()&&i.length===0)return"";let n=[];r.title?.trim()&&n.push(`TOPIC: ${r.title}`);for(let o of i)if(o.comment?.trim()&&n.push(`  \u2022 Teacher note: ${o.comment.trim()}`),o.content?.trim()){let s=o.content.replace(/<[^>]+>/g,"").trim().slice(0,600);s&&n.push(`  ${s}`)}return n.join(`
`)}).filter(Boolean).join(`

`)}async function h(e){let t=e.headers.get("Authorization");if(!t?.match(/^Bearer\s+\S+$/i))return null;try{let r=c(Deno.env.get("SUPABASE_URL"),Deno.env.get("SUPABASE_ANON_KEY"),{global:{headers:{Authorization:t}},auth:{persistSession:!1}}),{data:i,error:n}=await r.auth.getUser();return n||!i.user?null:r}catch{return null}}async function f(e,t,r,i){if(t!==void 0&&(typeof t!="string"||!/^[a-z0-9][a-z0-9.-]{0,119}$/.test(t)))throw new Error("Invalid model ID.");let{data:n,error:o}=await e.rpc("aura_generation_model",{p_provider:r,p_capability:i,p_model:t??null});if(o||!n||n.enabled!==!0||n.provider!==r||n.capability!==i||typeof n.model_id!="string"||t!==void 0&&n.model_id!==t)throw new Error("Selected model or configured default is unavailable. No fallback model was used.");return n}Deno.serve(async e=>{if(e.method==="OPTIONS")return new Response("ok",{headers:l});if(e.method!=="POST")return a(405,{error:"Use POST."});let t=await h(e);if(!t)return a(401,{error:"Sign in required."});try{let{data:r,error:i}=await t.rpc("aura_generation_reserve",{p_request_id:crypto.randomUUID()});if(i||typeof r?.allowed!="boolean")return a(503,{error:"Generation safety limits are unavailable."});if(!r.allowed)return a(429,{error:"Generation limit reached. Try again later."})}catch{return a(503,{error:"Generation safety limits are unavailable."})}try{let{chapter_id:r,model:i}=await e.json();if(!r)return a(400,{error:"chapter_id is required."});let{data:n,error:o}=await t.rpc("aura_generation_access",{p_kind:"Chapter",p_target_id:r});if(o||n!==!0)return a(403,{error:"This target is unavailable or you do not have permission."});let s={retryOptions:{attempts:1}};return a(410,{ok:!1,retired:!0,chapter_id:r,model:i??null,error:"aura-generate-chapter-ai is retired. Author chapter description, objectives, and prerequisites in the Outline stage (Aura_Source.final_structure); Trigger 2 syncs them to Aura_Chapters automatically."})}catch(r){return console.error("[aura-generate-chapter-ai]",r?.message??r),a(500,{error:r?.message??"Unknown error"})}});
