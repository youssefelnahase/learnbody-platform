import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { AwsClient } from "aws4fetch";

const appRoot = path.resolve(import.meta.dirname, "..");
const packageRoot = path.resolve(appRoot, "..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(appRoot, ".env.local"));

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const r2Endpoint = (process.env.R2_ENDPOINT || "").replace(/\/+$/, "");
const r2AccessKey = process.env.R2_ACCESS_KEY_ID;
const r2SecretKey = process.env.R2_SECRET_ACCESS_KEY;
const r2Bucket = process.env.R2_BUCKET_NAME || "learnbody-videos";

if (!supabaseUrl || !serviceKey) {
  throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function uploadSensationVideo() {
  const videoPath = path.join(packageRoot, "content", "sensation", "learnbody-sensation-video-v4.mp4");
  const r2Key = "lessons/sensation/learnbody-sensation-video-v4.mp4";
  if (!fs.existsSync(videoPath)) {
    console.warn("Sensation video file not found:", videoPath);
    return null;
  }
  const bytes = fs.readFileSync(videoPath);
  if (r2Endpoint && r2AccessKey && r2SecretKey) {
    const client = new AwsClient({
      accessKeyId: r2AccessKey,
      secretAccessKey: r2SecretKey,
      service: "s3",
      region: "auto",
    });
    const url = `${r2Endpoint}/${r2Bucket}/${r2Key}`;
    const res = await client.fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "video/mp4" },
      body: bytes,
    });
    if (!res.ok) {
      throw new Error(`Failed to upload Sensation video to R2 (${res.status}): ${await res.text()}`);
    }
    console.log("Uploaded Sensation v4 video to R2:", r2Key);
  }
  return { r2Key, sizeBytes: bytes.length };
}

const COMING_SOON_TOPICS = [
  // Physiology (3-15; 1 is Sensation, 2 is Action Potential)
  { slug: "synapse-neurotransmitters", title_en: "The Synapse & Neurotransmitters", title_ar: "المشبك العصبي والنواقل العصبية", category: "physiology" },
  { slug: "nerve-conduction-120ms", title_en: "How the Brain Signals at 120 m/s", title_ar: "كيف يرسل الدماغ إشارات بسرعة 120 م/ث؟", category: "physiology" },
  { slug: "autonomic-nervous-system", title_en: "Sympathetic vs. Parasympathetic", title_ar: "الجهاز العصبي الودي ونظير الودي", category: "physiology" },
  { slug: "memory-formation", title_en: "Memory: How It Forms & Stores", title_ar: "الذاكرة: كيف تتكون وتتخزن؟", category: "physiology" },
  { slug: "sleep-stages", title_en: "Sleep Stages & Why Sleep Matters", title_ar: "النوم: مراحله وليه مهم؟", category: "physiology" },
  { slug: "pain-pathways", title_en: "Pain: Types & Ascending Pathways", title_ar: "الألم: أنواعه ومساراته", category: "physiology" },
  { slug: "neural-reflexes", title_en: "Neural Reflex Arcs", title_ar: "المنعكسات العصبية", category: "physiology" },
  { slug: "cns-vs-pns", title_en: "Central vs. Peripheral Nervous System", title_ar: "الجهاز العصبي المركزي مقابل الطرفي", category: "physiology" },
  { slug: "vestibular-balance", title_en: "Balance & the Vestibular System", title_ar: "التوازن والجهاز الدهليزي", category: "physiology" },
  { slug: "vision-eye-to-brain", title_en: "Vision: From Eye to Brain", title_ar: "الرؤية: من العين للدماغ", category: "physiology" },
  { slug: "hearing-mechanism", title_en: "Hearing: How We Hear", title_ar: "السمع: كيف نسمع؟", category: "physiology" },
  { slug: "smell-and-taste", title_en: "Smell & Taste Pathways", title_ar: "الشم والتذوق", category: "physiology" },
  { slug: "motor-movement", title_en: "Movement: From Thought to Muscle", title_ar: "الحركة: من الفكرة للعضلة", category: "physiology" },

  // Anatomy (16-25)
  { slug: "heart-anatomy-60s", title_en: "Heart Anatomy in 60 Seconds", title_ar: "القلب: التشريح في 60 ثانية", category: "anatomy" },
  { slug: "lungs-respiratory-tract", title_en: "Lungs & Respiratory System", title_ar: "الرئتان والجهاز التنفسي", category: "anatomy" },
  { slug: "kidney-nephron", title_en: "The Kidney: Filtration Unit", title_ar: "الكلية: وحدة الترشيح", category: "anatomy" },
  { slug: "liver-factory", title_en: "The Liver: Body's Factory", title_ar: "الكبد: مصنع الجسم", category: "anatomy" },
  { slug: "brain-regions", title_en: "Brain Regions & Key Functions", title_ar: "الدماغ: أهم المناطق ووظائفها", category: "anatomy" },
  { slug: "spine-spinal-cord", title_en: "Spine & Spinal Cord Anatomy", title_ar: "العمود الفقري والحبل الشوكي", category: "anatomy" },
  { slug: "bones-and-joints", title_en: "Essential Bones & Joints", title_ar: "العظام والمفاصل الأساسية", category: "anatomy" },
  { slug: "gi-tract-journey", title_en: "Digestive System: Food's Journey", title_ar: "الجهاز الهضمي: رحلة الطعام", category: "anatomy" },
  { slug: "major-blood-vessels", title_en: "Major Blood Vessels", title_ar: "الأوعية الدموية الكبرى", category: "anatomy" },
  { slug: "core-skeletal-muscles", title_en: "Core Skeletal Muscles", title_ar: "عضلات الجسم الأساسية", category: "anatomy" },

  // Internal Medicine (26-35) & Cardiology (36-40)
  { slug: "blood-pressure-120-80", title_en: "Blood Pressure: What Does 120/80 Mean?", title_ar: "ضغط الدم: يعني إيه 120/80؟", category: "cardiology" },
  { slug: "diabetes-type-1-vs-2", title_en: "Diabetes: Type 1 vs. Type 2", title_ar: "السكري: النوع الأول مقابل الثاني", category: "internal" },
  { slug: "anemia-types-causes", title_en: "Anemia: Types & Causes", title_ar: "فقر الدم (الأنيميا): الأنواع والأسباب", category: "internal" },
  { slug: "angina-vs-mi", title_en: "Angina vs. Myocardial Infarction", title_ar: "الذبحة الصدرية مقابل جلطة القلب", category: "cardiology" },
  { slug: "asthma-mechanism", title_en: "Asthma: Mechanism & Treatment", title_ar: "الربو: ليه بيحصل وإزاي بيتعالج؟", category: "internal" },
  { slug: "renal-failure-early-signs", title_en: "Renal Failure: Early Warning Signs", title_ar: "الفشل الكلوي: العلامات المبكرة", category: "internal" },
  { slug: "thyroid-hyper-hypo", title_en: "Thyroid: Hyper vs. Hypothyroidism", title_ar: "الغدة الدرقية: فرط ونقص النشاط", category: "internal" },
  { slug: "cholesterol-atherosclerosis", title_en: "Cholesterol & Atherosclerosis", title_ar: "الكوليسترول وتصلب الشرايين", category: "cardiology" },
  { slug: "dehydration-fluid-balance", title_en: "Dehydration & Fluid Balance", title_ar: "الجفاف وتوازن السوائل", category: "internal" },
  { slug: "fever-mechanism", title_en: "Fever: Why Body Temperature Rises", title_ar: "الحمى: ليه الجسم بيسخن؟", category: "internal" },
  { slug: "inflammation-friend-or-foe", title_en: "Inflammation: Friend or Foe?", title_ar: "الالتهاب: صديق أم عدو؟", category: "internal" },
  { slug: "immunity-lines-of-defense", title_en: "Immunity: Lines of Defense", title_ar: "المناعة: خطوط الدفاع", category: "internal" },
  { slug: "essential-vitamins-deficiency", title_en: "Essential Vitamins & Deficiencies", title_ar: "الفيتامينات الأساسية ونقصها", category: "internal" },
  { slug: "obesity-insulin-resistance", title_en: "Obesity & Insulin Resistance", title_ar: "السمنة ومقاومة الإنسولين", category: "internal" },
  { slug: "cbc-blood-test-guide", title_en: "Reading a CBC Blood Test Simply", title_ar: "قراءة تحليل الدم CBC ببساطة", category: "cardiology" },

  // Pharmacology (41-50)
  { slug: "antibiotics-mechanisms", title_en: "Antibiotics: How They Work", title_ar: "المضادات الحيوية: إزاي بتشتغل؟", category: "pharma" },
  { slug: "analgesics-paracetamol-nsaids", title_en: "Analgesics: Paracetamol vs. NSAIDs", title_ar: "المسكنات: باراسيتامول مقابل NSAIDs", category: "pharma" },
  { slug: "antihypertensives-classes", title_en: "Blood Pressure Drugs: Main Classes", title_ar: "أدوية الضغط: الأنواع الرئيسية", category: "pharma" },
  { slug: "insulin-types-profiles", title_en: "Insulin Types & Time Profiles", title_ar: "الأنسولين وأنواعه", category: "pharma" },
  { slug: "antihistamines-allergy", title_en: "Antihistamines & Allergy", title_ar: "مضادات الهيستامين والحساسية", category: "pharma" },
  { slug: "statins-cholesterol", title_en: "Cholesterol Drugs (Statins)", title_ar: "أدوية الكوليسترول (Statins)", category: "pharma" },
  { slug: "drugs-before-meals", title_en: "Why Some Drugs Are Taken Before Meals", title_ar: "ليه بعض الأدوية بتتاخد قبل الأكل؟", category: "pharma" },
  { slug: "common-drug-interactions", title_en: "Common Drug Interactions", title_ar: "التفاعلات الدوائية الشائعة", category: "pharma" },
  { slug: "beta-blockers-cardiology", title_en: "Heart Drugs: Beta-blockers Simply", title_ar: "أدوية القلب: Beta-blockers ببساطة", category: "pharma" },
  { slug: "vaccines-how-they-protect", title_en: "Vaccines: How They Protect You", title_ar: "اللقاحات: إزاي بتحميك؟", category: "pharma" },
];

async function upsertCourseBundle(bundle) {
  const { data: existingCourse } = await supabase
    .from("courses")
    .select("id")
    .eq("slug", bundle.course.slug)
    .maybeSingle();

  let courseId;
  if (existingCourse) {
    courseId = existingCourse.id;
    await supabase.from("courses").update(bundle.course).eq("id", courseId);
  } else {
    const { data: inserted, error } = await supabase
      .from("courses")
      .insert(bundle.course)
      .select("id")
      .single();
    if (error) throw error;
    courseId = inserted.id;
  }

  const { data: existingMod } = await supabase
    .from("modules")
    .select("id")
    .eq("course_id", courseId)
    .eq("sort_order", 1)
    .maybeSingle();

  let moduleId;
  if (existingMod) {
    moduleId = existingMod.id;
    await supabase.from("modules").update({ ...bundle.module, course_id: courseId }).eq("id", moduleId);
  } else {
    const { data: insertedMod, error } = await supabase
      .from("modules")
      .insert({ ...bundle.module, course_id: courseId })
      .select("id")
      .single();
    if (error) throw error;
    moduleId = insertedMod.id;
  }

  const { data: existingLesson } = await supabase
    .from("lessons")
    .select("id")
    .eq("slug", bundle.lesson.slug)
    .maybeSingle();

  let lessonId;
  if (existingLesson) {
    lessonId = existingLesson.id;
    await supabase.from("lessons").update({ ...bundle.lesson, module_id: moduleId }).eq("id", lessonId);
  } else {
    const { data: insertedLesson, error } = await supabase
      .from("lessons")
      .insert({ ...bundle.lesson, module_id: moduleId })
      .select("id")
      .single();
    if (error) throw error;
    lessonId = insertedLesson.id;
  }

  if (bundle.assets) {
    const { data: existingAsset } = await supabase
      .from("lesson_assets")
      .select("id")
      .eq("lesson_id", lessonId)
      .maybeSingle();
    if (existingAsset) {
      await supabase.from("lesson_assets").update({ ...bundle.assets, lesson_id: lessonId }).eq("id", existingAsset.id);
    } else {
      await supabase.from("lesson_assets").insert({ ...bundle.assets, lesson_id: lessonId });
    }
  }

  if (bundle.questions?.length) {
    await supabase.from("questions").delete().eq("lesson_id", lessonId);
    const { error } = await supabase
      .from("questions")
      .insert(bundle.questions.map((q) => ({ ...q, lesson_id: lessonId })));
    if (error) throw error;
  }

  if (bundle.flashcards?.length) {
    await supabase.from("flashcards").delete().eq("lesson_id", lessonId);
    const { error } = await supabase
      .from("flashcards")
      .insert(bundle.flashcards.map((f) => ({ ...f, lesson_id: lessonId })));
    if (error) throw error;
  }

  return { courseId, lessonId };
}

async function main() {
  const uploadResult = await uploadSensationVideo();

  // 1. Sensation (status = 'in_review' until owner medical review passes!)
  const sensationIds = await upsertCourseBundle({
    course: {
      slug: "sensation",
      title_en: "Sensation: Skin to Brain",
      title_ar: "الإحساس: من الجلد إلى الدماغ",
      description_en:
        "Follow a touch, temperature, or pain signal from specialized skin receptors all the way to conscious perception in the somatosensory cortex.",
      description_ar:
        "كيف تنتقل اللمسة أو الحرارة أو الألم من مستقبلات الجلد إلى الإدراك الواعي في الدماغ في أجزاء من الثانية.",
      category: "physiology",
      level: "beginner",
      price_egp: 75,
      old_price_egp: null,
      badge: "new",
      learning_outcomes_en: [
        "How specialized sensory receptors transduce stimuli into electrical signals",
        "Why myelination and nodes of Ranvier enable rapid saltatory conduction",
        "Step-by-step synaptic transmission with Ca2+ channels and neurotransmitters",
        "Spinal cord relay pathways (dorsal column vs. spinothalamic tract)",
        "How the somatosensory cortex turns neural impulses into conscious perception",
      ],
      learning_outcomes_ar: [
        "كيف تحوّل المستقبلات الحسية المؤثر الفيزيائي إلى إشارة كهربائية",
        "لماذا يسرّع غلاف المايلين وعقد رانفييه الانتقال القفزي للإشارة",
        "خطوات انتقال الإشارة عبر المشبك العصبي بواسطة الكالسيوم والنواقل العصبية",
        "صعود الإشارة عبر مسارات الحبل الشوكي للدماغ",
        "أين وكيف يحدث الإدراك الواعي للإحساس",
      ],
      instructor_name: "Youssef El-Nahas",
      instructor_title_en: "Medical student & researcher • Al-Azhar University",
      instructor_title_ar: "طالب طب وباحث • جامعة الأزهر",
      status: "in_review",
    },
    module: {
      title_en: "Module 1 — The Journey Begins",
      title_ar: "الوحدة 1 — رحلة الإحساس",
      sort_order: 1,
    },
    lesson: {
      slug: "sensation",
      title_en: "Sensation: From Skin Receptors to Brain",
      title_ar: "الإحساس: من الجلد إلى الدماغ",
      summary_preview_en:
        "5 high-yield points covering receptors, saltatory conduction, synaptic transmission, spinal tracts, and cortical perception.",
      summary_preview_ar:
        "5 نقاط مركّزة تغطي المستقبلات، والانتقال القفزي، والمشبك العصبي، والحبل الشوكي، والإدراك.",
      video_duration_sec: 97,
      sort_order: 1,
      r2_video_key: uploadResult?.r2Key ?? "lessons/sensation/learnbody-sensation-video-v4.mp4",
      transcript_en:
        "1. Sensory Receptors: Any touch, heat, or pain begins at specialized sensory receptors in the skin. The receptor converts the physical stimulus into a small local electrical signal, which triggers an action potential once threshold is crossed.\n\n2. Axon Conduction: The signal travels along the axon as an action potential. Myelin insulates the axon and allows the impulse to jump quickly between nodes of Ranvier without losing strength.\n\n3. Synapse: At the axon terminal, the action potential opens calcium channels and synaptic vesicles release neurotransmitters into the synaptic cleft, binding receptors on the next neuron to initiate a new impulse.\n\n4. Brain Perception: Signals ascend via spinal cord tracts (dorsal column for fine touch/pressure; spinothalamic for pain/temperature) to the thalamus and somatosensory cortex, where conscious perception and response happen.",
      transcript_ar:
        "1. المستقبلات: أي لمسة أو حرارة أو ألم بتبدأ من مستقبلات حسية متخصصة في الجلد. المستقبل بيحوّل المؤثر الفيزيائي لإشارة كهربائية صغيرة، ولو وصلت لحد معين بتتحول لجهد فعل وتبدأ الرحلة.\n\n2. داخل العصبون: الإشارة بتسافر على طول المحور العصبي كجهد فعل، وغلاف المايلين بيعزل المحور وبيخلي الإشارة تقفز بسرعة بين عقد رانفييه، فتوصل بسرعة من غير ما تضعف.\n\n3. المشبك: لما الإشارة توصل لنهاية العصبون، الحويصلات بتطلق نواقل عصبية في الشق المشبكي، والنواقل دي بترتبط بمستقبلات العصبون اللي بعده، فتتولد فيه إشارة جديدة وتكمل الرحلة.\n\n4. الدماغ والإدراك: الإشارة بتصعد عبر الحبل الشوكي للدماغ، وبتتعالج في مناطق الإحساس، وساعتها بس بتحس فعلاً باللمسة أو الحرارة أو الألم، والدماغ بيقرر الاستجابة المناسبة.",
      is_video_free: true,
      status: "in_review",
    },
    assets: {
      summary_en:
        "Stimulus -> Sensory receptor -> Action potential -> Myelinated axon -> Synapse & neurotransmitters -> Spinal cord -> Brain -> Conscious perception.",
      summary_ar:
        "مؤثر <- مستقبل حسي <- جهد فعل <- محور عصبي <- مشبك ونواقل عصبية <- حبل شوكي <- دماغ <- إحساس وإدراك.",
      summary_points_en: [
        "Specialized cutaneous receptors convert touch, heat, pain, or pressure into a local electrical signal; crossing threshold generates an action potential.",
        "Along myelinated axons, action potentials leap between nodes of Ranvier (saltatory conduction) for faster, energy-efficient transmission.",
        "At the presynaptic terminal, Ca2+ influx triggers vesicles to release neurotransmitters that bind receptors on the postsynaptic neuron.",
        "Ascending tracts carry fine touch/pressure (dorsal column) and pain/temperature (spinothalamic tract) through the spinal cord toward the thalamus.",
        "Conscious perception happens in the brain's primary somatosensory cortex, which interprets the signal and coordinates a response.",
      ],
      summary_points_ar: [
        "أي لمسة أو حرارة أو ألم تبدأ من مستقبلات حسية متخصصة في الجلد تحوّل المؤثر لإشارة كهربائية صغيرة تتولد بعدها جهد فعل عند تجاوز العتبة.",
        "تنتقل الإشارة على طول المحور العصبي، وفي الألياف المغلفة بالمايلين تقفز بسرعة بين عقد رانفييه (انتقال قفزي موفّر للطاقة).",
        "عند نهاية العصبون يفتح جهد الفعل قنوات كالسيوم فتطلق الحويصلات النواقل العصبية في الشق المشبكي لترتبط بمستقبلات العصبون التالي.",
        "تصعد الإشارة عبر مسارات الحبل الشوكي (اللمس الدقيق عبر Dorsal column والألم والحرارة عبر Spinothalamic) نحو الدماغ.",
        "يتم التفسير والإدراك الواعي في مناطق الإحساس بالدماغ، وهناك يتحدد رد الفعل المناسب.",
      ],
    },
    questions: [
      {
        question_en: "Which structure converts a physical stimulus in the skin into an initial electrical signal?",
        question_ar: "أي تركيب يحوّل المؤثر الفيزيائي لإشارة كهربائية في الجلد؟",
        options_en: ["Node of Ranvier", "Synaptic vesicle", "Sensory receptor", "Somatosensory cortex"],
        options_ar: ["عقدة رانفييه", "الحويصلة المشبكية", "المستقبل الحسي", "القشرة الحسية"],
        correct_index: 2,
        explanation_en: "Correct! Specialized sensory receptors in the skin transduce physical stimuli into electrical signals.",
        explanation_ar: "إجابة صحيحة! المستقبل الحسي هو الذي يحوّل المؤثر الفيزيائي لإشارة كهربائية.",
        is_free_preview: true,
        sort_order: 1,
      },
      {
        question_en: "Saltatory conduction of an action potential occurs because of:",
        question_ar: "الانتقال القفزي للإشارة العصبية يحدث بسبب:",
        options_en: ["Neurotransmitter vesicles", "Myelin sheath and nodes of Ranvier", "Spinal cord white matter only", "Skin receptors"],
        options_ar: ["النواقل العصبية", "غلاف المايلين وعقد رانفييه", "الحبل الشوكي فقط", "المستقبلات الجلدية"],
        correct_index: 1,
        explanation_en: "Myelin insulates internodes so action potentials regenerate rapidly at nodes of Ranvier.",
        explanation_ar: "غلاف المايلين يعزل المحور فتقفز الإشارة بسرعة بين عقد رانفييه.",
        is_free_preview: false,
        sort_order: 2,
      },
      {
        question_en: "When an action potential reaches the presynaptic terminal, what happens first?",
        question_ar: "عند وصول جهد الفعل لنهاية العصبون، ماذا يحدث أولاً؟",
        options_en: ["Direct generation of perception in cortex", "Arrival in the spinal cord", "Closure of all receptor channels", "Release of neurotransmitters from vesicles"],
        options_ar: ["توليد إحساس في الدماغ مباشرة", "وصول الإشارة للحبل الشوكي", "إغلاق قنوات الصوديوم في الجلد", "إطلاق نواقل عصبية من الحويصلات"],
        correct_index: 3,
        explanation_en: "Calcium entry triggers synaptic vesicles to release neurotransmitters across the synaptic cleft.",
        explanation_ar: "دخول الكالسيوم يدفع الحويصلات لإطلاق النواقل العصبية في الشق المشبكي.",
        is_free_preview: false,
        sort_order: 3,
      },
      {
        question_en: "Where does conscious perception of sensation take place?",
        question_ar: "أين يتم الإدراك الواعي بالإحساس؟",
        options_en: ["The brain (somatosensory cortex)", "The cutaneous sensory receptor", "The spinal cord alone", "The synaptic cleft"],
        options_ar: ["الدماغ (مناطق الإحساس)", "المستقبل الحسي", "الحبل الشوكي فقط", "المشبك العصبي"],
        correct_index: 0,
        explanation_en: "Conscious awareness requires processing in the somatosensory regions of the brain.",
        explanation_ar: "الإدراك الواعي يتم فقط عند معالجة الإشارة في مناطق الإحساس بالدماغ.",
        is_free_preview: false,
        sort_order: 4,
      },
      {
        question_en: "Order the sensory pathway from stimulus to awareness:",
        question_ar: "رتّب رحلة الإحساس بالترتيب الصحيح:",
        options_en: [
          "Brain -> Synapse -> Receptor -> Action potential",
          "Synapse -> Receptor -> Brain -> Action potential",
          "Receptor -> Action potential -> Synapse -> Brain",
          "Action potential -> Brain -> Receptor -> Synapse",
        ],
        options_ar: [
          "دماغ <- مشبك <- مستقبل <- جهد فعل",
          "مشبك <- مستقبل <- دماغ <- جهد فعل",
          "مستقبل <- جهد فعل <- مشبك <- دماغ",
          "جهد فعل <- دماغ <- مستقبل <- مشبك",
        ],
        correct_index: 2,
        explanation_en: "Stimuli excite receptors, fire action potentials along axons, cross synapses, and reach the brain.",
        explanation_ar: "المستقبل يبدأ الإشارة ثم تنتقل كجهد فعل ثم تعبر المشبك لتصل للدماغ.",
        is_free_preview: false,
        sort_order: 5,
      },
    ],
    flashcards: [
      { front_en: "Sensory Receptor", back_en: "Converts a physical or chemical stimulus into an electrical signal.", front_ar: "مستقبل حسي", back_ar: "يحوّل المؤثر لإشارة كهربائية.", is_free_preview: true, sort_order: 1 },
      { front_en: "Action Potential", back_en: "Electrical signal propagating along a neuron once threshold is crossed.", front_ar: "جهد الفعل (Action Potential)", back_ar: "إشارة كهربائية تنتقل على طول العصبون بعد تجاوز العتبة.", is_free_preview: false, sort_order: 2 },
      { front_en: "Myelin Sheath", back_en: "Insulating lipid layer that accelerates saltatory conduction.", front_ar: "المايلين (Myelin)", back_ar: "غلاف عازل يسرّع الانتقال القفزي.", is_free_preview: false, sort_order: 3 },
      { front_en: "Nodes of Ranvier", back_en: "Gaps in the myelin sheath where the electrical impulse jumps.", front_ar: "عقد رانفييه (Nodes of Ranvier)", back_ar: "فجوات في المايلين تقفز بينها الإشارة.", is_free_preview: false, sort_order: 4 },
      { front_en: "Synapse", back_en: "Junction where signals pass between neurons via neurotransmitters.", front_ar: "مشبك عصبي (Synapse)", back_ar: "نقطة اتصال تنتقل فيها الإشارة عبر نواقل عصبية.", is_free_preview: false, sort_order: 5 },
      { front_en: "Perception", back_en: "Brain interpretation of ascending sensory signals as conscious sensation.", front_ar: "الإدراك (Perception)", back_ar: "تفسير الدماغ للإشارة كإحساس واعٍ.", is_free_preview: false, sort_order: 6 },
    ],
  });

  if (uploadResult) {
    await supabase
      .from("media_library")
      .upsert(
        {
          title: "Sensation Animation v4 (97s Silent)",
          r2_key: uploadResult.r2Key,
          file_type: "video",
          mime_type: "video/mp4",
          size_bytes: uploadResult.sizeBytes,
          lesson_id: sensationIds.lessonId,
        },
        { onConflict: "r2_key" }
      );
  }

  // 2. Action Potential (status = 'draft', video not produced yet)
  const actionIds = await upsertCourseBundle({
    course: {
      slug: "action-potential",
      title_en: "Action Potential: Step by Step",
      title_ar: "جهد الفعل خطوة بخطوة",
      description_en:
        "Understand resting potential (-70 mV), threshold (-55 mV), Na+ depolarization, K+ repolarization, and the refractory period in under 90 seconds.",
      description_ar:
        "إزاي العصبون بيولّد إشارة كهربائية من جهد الراحة للعتبة للقمة ثم العودة للراحة.",
      category: "physiology",
      level: "beginner",
      price_egp: 75,
      old_price_egp: null,
      badge: "new",
      learning_outcomes_en: [
        "What maintains the -70 mV resting membrane potential",
        "The -55 mV threshold and the all-or-none principle",
        "How voltage-gated Na+ channels drive rapid depolarization to +30 mV",
        "How K+ efflux restores negative membrane potential",
        "Absolute vs. relative refractory periods",
      ],
      learning_outcomes_ar: [
        "ما الذي يحافظ على جهد الراحة (-70 mV)",
        "العتبة (-55 mV) ومبدأ الكل أو لا شيء",
        "دخول الصوديوم Na+ وإزالة الاستقطاب للقمة +30 mV",
        "خروج البوتاسيوم K+ وإعادة الاستقطاب",
        "الفترة الحرجة المطلقة والنسبية",
      ],
      instructor_name: "Youssef El-Nahas",
      instructor_title_en: "Medical student & researcher • Al-Azhar University",
      instructor_title_ar: "طالب طب وباحث • جامعة الأزهر",
      status: "draft",
    },
    module: {
      title_en: "Module 1 — Electrical Signaling",
      title_ar: "الوحدة 1 — الإشارة الكهربائية",
      sort_order: 1,
    },
    lesson: {
      slug: "action-potential",
      title_en: "Action Potential: Step by Step",
      title_ar: "جهد الفعل خطوة بخطوة",
      summary_preview_en: "Resting -70 -> Threshold -55 -> Na+ in (+30) -> K+ out -> Hyperpolarization -> Reset.",
      summary_preview_ar: "راحة -70 <- عتبة -55 <- Na+ داخل (+30) <- K+ خارج <- فرط استقطاب <- عودة للراحة.",
      video_duration_sec: 90,
      sort_order: 1,
      status: "draft",
    },
    assets: {
      summary_en: "Resting -70 mV -> Threshold -55 mV -> Depolarization (+30 mV) -> Repolarization -> Hyperpolarization.",
      summary_ar: "راحة -70 <- عتبة -55 <- Na+ داخل (قمة +30) <- K+ خارج <- فرط استقطاب <- عودة للراحة.",
      summary_points_en: [
        "Resting membrane potential (~-70 mV) is maintained by ion gradients and the Na+/K+ pump.",
        "Reaching threshold (-55 mV) triggers an all-or-none action potential.",
        "Voltage-gated Na+ channels open rapidly, causing depolarization to ~+30 mV.",
        "Na+ channels inactivate and voltage-gated K+ channels open for repolarization.",
        "Brief hyperpolarization enforces the refractory period before resetting to -70 mV.",
      ],
      summary_points_ar: [
        "جهد الراحة (-70 mV): فرق تركيز Na+ وK+ عبر الغشاء وتحافظ عليه مضخة Na+/K+.",
        "العتبة (-55 mV) ومبدأ الكل أو لا شيء: إما يتولد جهد فعل كامل أو لا يتولد.",
        "إزالة الاستقطاب: قنوات Na+ تفتح فيدخل الصوديوم ويصعد الجهد إلى +30 mV.",
        "إعادة الاستقطاب: قنوات Na+ تغلق وقنوات K+ تفتح فيخرج البوتاسيوم.",
        "فرط الاستقطاب والفترة الحرجة تمنع ارتداد الإشارة للخلف قبل العودة للراحة.",
      ],
    },
    questions: [
      {
        question_en: "Typical resting membrane potential of a neuron is approximately:",
        question_ar: "جهد الراحة في العصبون حوالي؟",
        options_en: ["+30 mV", "-55 mV", "-70 mV", "0 mV"],
        options_ar: ["+30 mV", "-55 mV", "-70 mV", "0 mV"],
        correct_index: 2,
        explanation_en: "Resting neurons typically sit near -70 mV.",
        explanation_ar: "جهد الراحة النموذجي في العصبون حوالي -70 mV.",
        is_free_preview: true,
        sort_order: 1,
      },
      {
        question_en: "An action potential fires once membrane voltage reaches:",
        question_ar: "جهد الفعل يتولد عندما يصل الجهد إلى؟",
        options_en: ["Peak (+30 mV)", "Threshold (-55 mV)", "Resting state", "Hyperpolarization"],
        options_ar: ["القمة +30 mV", "العتبة -55 mV", "جهد الراحة", "فرط الاستقطاب"],
        correct_index: 1,
        explanation_en: "Crossing -55 mV triggers voltage-gated Na+ channel opening.",
        explanation_ar: "تجاوز العتبة -55 mV يفتح قنوات الصوديوم.",
        is_free_preview: false,
        sort_order: 2,
      },
      {
        question_en: "Depolarization is primarily caused by:",
        question_ar: "إزالة الاستقطاب تحدث أساساً بسبب؟",
        options_en: ["Ca2+ influx", "K+ efflux", "Na+/K+ pump", "Na+ influx"],
        options_ar: ["دخول Ca2+", "خروج K+", "مضخة Na+/K+", "دخول Na+"],
        correct_index: 3,
        explanation_en: "Rapid Na+ entry drives membrane voltage toward +30 mV.",
        explanation_ar: "دخول أيونات الصوديوم يرفع الجهد نحو القمة الموجبة.",
        is_free_preview: false,
        sort_order: 3,
      },
      {
        question_en: "Repolarization is primarily caused by:",
        question_ar: "إعادة الاستقطاب تحدث أساساً بسبب؟",
        options_en: ["K+ efflux", "Na+ influx", "Closing K+ channels", "Opening Ca2+ channels"],
        options_ar: ["خروج K+", "دخول Na+", "إغلاق قنوات K+", "فتح قنوات Ca2+"],
        correct_index: 0,
        explanation_en: "K+ ions leave the cell through voltage-gated K+ channels.",
        explanation_ar: "خروج البوتاسيوم يعيد الجهد للوضع السالب.",
        is_free_preview: false,
        sort_order: 4,
      },
      {
        question_en: "The all-or-none principle means:",
        question_ar: "مبدأ «الكل أو لا شيء» يعني؟",
        options_en: [
          "Amplitude grows with stronger stimuli",
          "It occurs without a threshold",
          "An action potential fires at full amplitude or not at all",
          "It requires no ion channels",
        ],
        options_ar: [
          "قوته تزيد مع قوة المنبه",
          "يحدث من غير عتبة",
          "جهد الفعل يتولد كاملاً أو لا يتولد",
          "لا يحتاج قنوات أيونية",
        ],
        correct_index: 2,
        explanation_en: "Once threshold is met, every action potential has the same characteristic amplitude.",
        explanation_ar: "عند الوصول للعتبة يتولد جهد الفعل بنفس الحجم دائماً.",
        is_free_preview: false,
        sort_order: 5,
      },
    ],
    flashcards: [
      { front_en: "Resting Potential", back_en: "-70 mV: high Na+ outside, high K+ inside.", front_ar: "جهد الراحة", back_ar: "-70 mV، صوديوم برّه وبوتاسيوم جوّه.", is_free_preview: true, sort_order: 1 },
      { front_en: "Threshold", back_en: "-55 mV: critical voltage required to fire an action potential.", front_ar: "العتبة", back_ar: "-55 mV، الحد الذي يتولد بعده جهد الفعل.", is_free_preview: false, sort_order: 2 },
      { front_en: "Depolarization", back_en: "Rapid Na+ influx raising potential toward +30 mV.", front_ar: "إزالة الاستقطاب", back_ar: "دخول Na+ وارتفاع الجهد للقمة.", is_free_preview: false, sort_order: 3 },
      { front_en: "Repolarization", back_en: "K+ efflux returning membrane voltage back toward negative.", front_ar: "إعادة الاستقطاب", back_ar: "خروج K+ وعودة الجهد للسالب.", is_free_preview: false, sort_order: 4 },
      { front_en: "Hyperpolarization", back_en: "Temporary dip below -70 mV before returning to rest.", front_ar: "فرط الاستقطاب", back_ar: "نزول مؤقت تحت -70 mV.", is_free_preview: false, sort_order: 5 },
      { front_en: "Refractory Period", back_en: "Interval during which a new action potential cannot fire (absolute) or needs a stronger stimulus (relative).", front_ar: "الفترة الحرجة", back_ar: "فترة تمنع توليد جهد فعل جديد أو تتطلب منبّهاً أقوى.", is_free_preview: false, sort_order: 6 },
    ],
  });

  // 3. Seed remaining topics (#3-#50) as coming_soon
  const seededIdsByCategory = {
    physiology: [sensationIds.courseId, actionIds.courseId],
    anatomy: [],
    internal: [],
    cardiology: [],
    pharma: [],
  };

  for (const topic of COMING_SOON_TOPICS) {
    const res = await upsertCourseBundle({
      course: {
        slug: topic.slug,
        title_en: topic.title_en,
        title_ar: topic.title_ar,
        description_en: `60-second animated lesson, summary PDF, 5 MCQs, and 6 flashcards on ${topic.title_en}.`,
        description_ar: `فيديو أنيميشن 60 ثانية، ملخص PDF، 5 أسئلة MCQ، و6 فلاش كاردز حول ${topic.title_ar}.`,
        category: topic.category,
        level: "beginner",
        price_egp: 75,
        old_price_egp: null,
        badge: "coming_soon",
        learning_outcomes_en: [
          `Core mechanism of ${topic.title_en} in 60 seconds`,
          "High-yield summary PDF for rapid exam review",
          "5 exam-style MCQs and 6 smart flashcards",
        ],
        learning_outcomes_ar: [
          `فهم آلية ${topic.title_ar} في 60 ثانية`,
          "ملخص PDF مركّز لمراجعة الامتحانات",
          "5 أسئلة MCQ و6 فلاش كاردز ذكية",
        ],
        instructor_name: "Youssef El-Nahas",
        instructor_title_en: "Medical student & researcher • Al-Azhar University",
        instructor_title_ar: "طالب طب وباحث • جامعة الأزهر",
        status: "coming_soon",
      },
      module: {
        title_en: "Module 1 — Core Concept",
        title_ar: "الوحدة 1 — الفكرة الأساسية",
        sort_order: 1,
      },
      lesson: {
        slug: topic.slug,
        title_en: topic.title_en,
        title_ar: topic.title_ar,
        video_duration_sec: 60,
        sort_order: 1,
        status: "coming_soon",
      },
    });
    seededIdsByCategory[topic.category].push(res.courseId);
  }

  // 4. Seed 3 Learning Paths matching mockup 06
  const paths = [
    {
      slug: "physiology-foundations",
      title_en: "Physiology Foundations",
      title_ar: "أساسيات الفسيولوجي",
      description_en: "Master cellular excitability, sensation, synapses, and autonomic control step by step.",
      description_ar: "أتقن الإشارات العصبية والإحساس والمشبك العصبي والجهاز العصبي الذاتي خطوة بخطوة.",
      category: "physiology",
      course_ids: seededIdsByCategory.physiology,
      total_hours: 1.5,
      status: "coming_soon",
      sort_order: 1,
    },
    {
      slug: "clinical-cardiology",
      title_en: "Clinical Cardiology",
      title_ar: "أساسيات القلب والباطنة",
      description_en: "Understand blood pressure, cardiac pumping, angina vs. MI, and atherosclerosis clearly.",
      description_ar: "افهم ضغط الدم وضخ القلب والذبحة مقابل الجلطة وتصلب الشرايين بوضوح.",
      category: "cardiology",
      course_ids: seededIdsByCategory.cardiology,
      total_hours: 1.0,
      status: "coming_soon",
      sort_order: 2,
    },
    {
      slug: "pharmacology-essentials",
      title_en: "Pharmacology Essentials",
      title_ar: "أساسيات الفارماكولوجي",
      description_en: "High-yield drug mechanisms: antibiotics, analgesics, beta-blockers, statins, and insulin.",
      description_ar: "آليات عمل أهم الأدوية: المضادات الحيوية، المسكنات، Beta-blockers، والإنسولين.",
      category: "pharma",
      course_ids: seededIdsByCategory.pharma,
      total_hours: 1.5,
      status: "coming_soon",
      sort_order: 3,
    },
    {
      slug: "anatomy-foundations",
      title_en: "Anatomy Foundations",
      title_ar: "أساسيات التشريح",
      description_en: "Visual 60-second anatomy walkthroughs covering heart, lungs, kidney, liver, brain, and musculoskeletal structures.",
      description_ar: "شرح تشريحي بصري في 60 ثانية للقلب والرئتين والكلية والكبد والدماغ والعضلات والعظام.",
      category: "anatomy",
      course_ids: seededIdsByCategory.anatomy,
      total_hours: 1.5,
      status: "coming_soon",
      sort_order: 4,
    },
    {
      slug: "internal-medicine-essentials",
      title_en: "Internal Medicine Essentials",
      title_ar: "أساسيات الباطنة",
      description_en: "Master diabetes, anemia, asthma, renal failure, thyroid disorders, immunity, and inflammation cleanly.",
      description_ar: "أتقن السكري والأنيميا والربو والفشل الكلوي والغدة الدرقية والمناعة والالتهاب بوضوح.",
      category: "internal",
      course_ids: seededIdsByCategory.internal,
      total_hours: 2.0,
      status: "coming_soon",
      sort_order: 5,
    },
  ];

  for (const p of paths) {
    await supabase.from("learning_paths").upsert(p, { onConflict: "slug" });
  }

  console.log("Database & R2 seed complete:", {
    sensationStatus: "in_review",
    actionPotentialStatus: "draft",
    comingSoonCount: COMING_SOON_TOPICS.length,
    learningPaths: paths.length,
  });
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
