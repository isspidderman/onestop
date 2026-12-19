import type { FieldDefinition, FormDefinition } from "./types";

/**
 * Sample form definitions for two FICTIONAL demo universities. They show the
 * engine handling very different structures from the same code. They are not
 * reproductions of any real university's form.
 */

const BOARDS = [
  { value: "CBSE", label: "CBSE" },
  { value: "CISCE", label: "CISCE (ICSE / ISC)" },
  { value: "NIOS", label: "NIOS" },
  { value: "STATE", label: "State board" },
  { value: "IB", label: "IB" },
  { value: "OTHER", label: "Other" },
];

const STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab", "Rajasthan",
  "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Other",
].map((s) => ({ value: s, label: s }));

const declaration = (id: string, content: string): FieldDefinition => ({
  id,
  type: "declaration",
  label: "Declaration",
  content,
});

/* -------- Demo University 1: compact engineering form (5 sections) -------- */

export const aravalliBtechForm: FormDefinition = {
  schemaVersion: 1,
  title: "B.Tech Admission Application 2027",
  description: "Application for undergraduate engineering programmes.",
  sections: [
    {
      id: "applicant",
      title: "Applicant details",
      fields: [
        { id: "candidate_name", type: "text", label: "Candidate name (as on Class 10 marksheet)", required: true, mapping: { source: "personal.full_name", transforms: [{ kind: "uppercase" }] }, validation: { maxLength: 100 } },
        { id: "dob", type: "date", label: "Date of birth", required: true, mapping: { source: "personal.date_of_birth" }, validation: { minDate: "today-25y", maxDate: "today-15y" } },
        {
          id: "gender",
          type: "radio",
          label: "Gender",
          required: true,
          options: [
            { value: "M", label: "Male" },
            { value: "F", label: "Female" },
            { value: "T", label: "Transgender" },
          ],
          mapping: { source: "personal.gender", transforms: [{ kind: "map_values", map: { male: "M", female: "F", other: "T" } }] },
        },
        { id: "email", type: "email", label: "Email", required: true, mapping: { source: "contact.email" } },
        { id: "mobile", type: "phone", label: "Mobile", required: true, mapping: { source: "contact.phone" } },
        { id: "state_of_domicile", type: "select", label: "State of domicile", required: true, options: STATES, mapping: { source: "address.state" } },
      ],
    },
    {
      id: "academics",
      title: "Academic record",
      fields: [
        { id: "x_board", type: "select", label: "Class 10 board", required: true, options: BOARDS, mapping: { source: "class10.board" } },
        { id: "x_percent", type: "number", label: "Class 10 aggregate (%)", required: true, validation: { min: 0, max: 100 }, mapping: { source: "class10.percentage" } },
        { id: "xii_board", type: "select", label: "Class 12 board", required: true, options: BOARDS, mapping: { source: "class12.board" } },
        {
          id: "xii_status",
          type: "radio",
          label: "Class 12 result",
          required: true,
          options: [
            { value: "passed", label: "Declared" },
            { value: "awaited", label: "Awaited" },
          ],
          mapping: { source: "class12.result_status" },
        },
        {
          id: "xii_pcm",
          type: "number",
          label: "Class 12 Physics, Chemistry and Mathematics aggregate (%)",
          description: "Average of the three subjects.",
          validation: { min: 0, max: 100 },
          visibleIf: { field: "xii_status", op: "eq", value: "passed" },
          requiredIf: { field: "xii_status", op: "eq", value: "passed" },
          mapping: { source: "class12.pcm_percentage", transforms: [{ kind: "round", decimals: 2 }] },
        },
        {
          id: "jee_appeared",
          type: "radio",
          label: "Have you appeared for JEE Main?",
          required: true,
          options: [
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ],
        },
        {
          id: "jee_percentile",
          type: "number",
          label: "JEE Main percentile",
          visibleIf: { field: "jee_appeared", op: "eq", value: "yes" },
          requiredIf: { field: "jee_appeared", op: "eq", value: "yes" },
          validation: { min: 0, max: 100 },
          mapping: { source: "exams[exam=JEE_MAIN].percentile" },
        },
      ],
    },
    {
      id: "programme",
      title: "Programme preference",
      fields: [
        {
          id: "branch_pref",
          type: "multiselect",
          label: "Branch preferences (up to 3)",
          required: true,
          validation: { minSelected: 1, maxSelected: 3 },
          options: [
            { value: "CSE", label: "Computer Science & Engineering" },
            { value: "ECE", label: "Electronics & Communication" },
            { value: "ME", label: "Mechanical Engineering" },
            { value: "CE", label: "Civil Engineering" },
            { value: "AIML", label: "CSE (AI & ML)" },
          ],
        },
        {
          id: "hostel",
          type: "radio",
          label: "Do you require hostel accommodation?",
          required: true,
          options: [
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ],
        },
      ],
    },
    {
      id: "documents",
      title: "Documents",
      fields: [
        { id: "photo", type: "file", label: "Recent passport-size photograph", required: true, document: { category: "photograph", accept: ["image/jpeg", "image/png"], maxSizeMb: 1 } },
        { id: "sign", type: "file", label: "Signature", required: true, document: { category: "signature", accept: ["image/jpeg", "image/png"], maxSizeMb: 1 } },
        { id: "x_marksheet", type: "file", label: "Class 10 marksheet", required: true, document: { category: "marksheet_10" } },
        {
          id: "jee_scorecard",
          type: "file",
          label: "JEE Main scorecard",
          visibleIf: { field: "jee_appeared", op: "eq", value: "yes" },
          requiredIf: { field: "jee_appeared", op: "eq", value: "yes" },
          document: { category: "entrance_scorecard" },
        },
      ],
    },
    {
      id: "declaration",
      title: "Declaration",
      fields: [
        declaration("truth_declaration", "I declare that the information provided is true. I understand that admission may be cancelled if any information is found to be false."),
        { id: "contact_consent", type: "consent", label: "I agree to be contacted by the admissions office about this application.", required: true },
      ],
    },
  ],
};

/* ---- Demo University 2: long multidisciplinary form (11 sections) ---- */

export const konkanUgForm: FormDefinition = {
  schemaVersion: 1,
  title: "Undergraduate Application 2027",
  description: "For B.A., B.Sc., B.Com. and BBA programmes.",
  sections: [
    {
      id: "intro",
      title: "Before you begin",
      fields: [
        { id: "intro_info", type: "info", label: "About this form", content: "Keep your Class 10 and Class 12 marksheets ready. You can save and return at any time." },
        { id: "applicant_type", type: "radio", label: "I am applying as", required: true, options: [
          { value: "indian", label: "Indian national" },
          { value: "nri", label: "NRI / OCI" },
          { value: "foreign", label: "Foreign national" },
        ] },
      ],
    },
    {
      id: "personal",
      title: "Personal details",
      fields: [
        { id: "first_name", type: "text", label: "First name", required: true, mapping: { source: "personal.full_name", transforms: [{ kind: "first_word" }] } },
        { id: "surname", type: "text", label: "Surname", description: "Leave blank if you do not have a surname.", mapping: { source: "personal.full_name", transforms: [{ kind: "last_words" }] } },
        { id: "birth_date", type: "date", label: "Date of birth", required: true, mapping: { source: "personal.date_of_birth" } },
        { id: "sex", type: "select", label: "Gender", required: true, options: [
          { value: "female", label: "Female" },
          { value: "male", label: "Male" },
          { value: "other", label: "Other" },
          { value: "prefer_not_to_say", label: "Prefer not to say" },
        ], mapping: { source: "personal.gender" } },
        { id: "nationality", type: "text", label: "Nationality", required: true, mapping: { source: "personal.nationality" } },
        { id: "passport_no", type: "text", label: "Passport number", visibleIf: { field: "applicant_type", op: "in", value: ["nri", "foreign"] }, requiredIf: { field: "applicant_type", op: "in", value: ["nri", "foreign"] }, validation: { pattern: "[A-Z0-9]{6,9}", patternMessage: "6 to 9 capital letters or digits" } },
        { id: "category", type: "select", label: "Category", required: true, visibleIf: { field: "applicant_type", op: "eq", value: "indian" }, options: [
          { value: "GEN", label: "General" },
          { value: "EWS", label: "EWS" },
          { value: "OBC_NCL", label: "OBC (Non-creamy layer)" },
          { value: "SC", label: "SC" },
          { value: "ST", label: "ST" },
        ], mapping: { source: "personal.category" } },
      ],
    },
    {
      id: "contact",
      title: "Contact details",
      fields: [
        { id: "email_id", type: "email", label: "Email address", required: true, mapping: { source: "contact.email" } },
        { id: "mobile_no", type: "phone", label: "Mobile number", required: true, mapping: { source: "contact.phone" } },
        { id: "alt_mobile", type: "phone", label: "Alternate mobile number", mapping: { source: "contact.alt_phone" } },
      ],
    },
    {
      id: "address",
      title: "Address",
      fields: [
        { id: "addr_line1", type: "text", label: "House / street", required: true, mapping: { source: "address.line1" } },
        { id: "addr_line2", type: "text", label: "Locality", mapping: { source: "address.line2" } },
        { id: "addr_city", type: "text", label: "City / town", required: true, mapping: { source: "address.city" } },
        { id: "addr_state", type: "select", label: "State", required: true, options: STATES, mapping: { source: "address.state" } },
        { id: "addr_pin", type: "text", label: "PIN code", required: true, validation: { pattern: "[1-9][0-9]{5}", patternMessage: "Enter a 6-digit PIN code" }, mapping: { source: "address.pincode" } },
      ],
    },
    {
      id: "family",
      title: "Parent / guardian information",
      fields: [
        { id: "father_name", type: "text", label: "Father's name", required: true, mapping: { source: "guardian.father_name" } },
        { id: "mother_name", type: "text", label: "Mother's name", required: true, mapping: { source: "guardian.mother_name" } },
        { id: "guardian_mobile", type: "phone", label: "Parent / guardian mobile", required: true, mapping: { source: "guardian.primary_phone" } },
        { id: "family_income", type: "select", label: "Annual family income", required: true, options: [
          { value: "lt_3l", label: "Below ₹3 lakh" },
          { value: "3_8l", label: "₹3 – 8 lakh" },
          { value: "gt_8l", label: "Above ₹8 lakh" },
        ] },
        { id: "scholarship_interest", type: "checkbox", label: "I would like to be considered for need-based scholarships", visibleIf: { field: "family_income", op: "in", value: ["lt_3l", "3_8l"] } },
      ],
    },
    {
      id: "school",
      title: "Academic qualifications",
      fields: [
        { id: "board_10", type: "select", label: "Class 10 board", required: true, options: BOARDS, mapping: { source: "class10.board" } },
        { id: "year_10", type: "number", label: "Class 10 year of passing", required: true, validation: { integer: true, min: 2015, max: 2027 }, mapping: { source: "class10.passing_year" } },
        { id: "marks_10", type: "number", label: "Class 10 percentage", required: true, validation: { min: 33, max: 100 }, mapping: { source: "class10.percentage" } },
        { id: "board_12", type: "select", label: "Class 12 board", required: true, options: BOARDS, mapping: { source: "class12.board" } },
        { id: "stream_12", type: "select", label: "Class 12 stream", required: true, options: [
          { value: "science_pcm", label: "Science (PCM)" },
          { value: "science_pcb", label: "Science (PCB)" },
          { value: "science_pcmb", label: "Science (PCMB)" },
          { value: "commerce", label: "Commerce" },
          { value: "humanities", label: "Humanities / Arts" },
          { value: "other", label: "Other" },
        ], mapping: { source: "class12.stream" } },
        {
          id: "subjects_12",
          type: "repeater",
          label: "Class 12 subject-wise marks",
          itemLabel: "subject",
          minItems: 5,
          maxItems: 7,
          mapping: { source: "class12.subjects" },
          fields: [
            { id: "subject", type: "text", label: "Subject", required: true, mapping: { source: "subject" } },
            { id: "obtained", type: "number", label: "Marks obtained", required: true, validation: { min: 0 }, mapping: { source: "marks_obtained" } },
            { id: "maximum", type: "number", label: "Maximum marks", required: true, validation: { min: 1 }, mapping: { source: "max_marks" } },
          ],
        },
      ],
    },
    {
      id: "entrance",
      title: "Entrance examination",
      fields: [
        { id: "cuet_taken", type: "radio", label: "Have you taken CUET (UG)?", required: true, options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ] },
        { id: "cuet_roll", type: "text", label: "CUET (UG) application number", visibleIf: { field: "cuet_taken", op: "eq", value: "yes" }, requiredIf: { field: "cuet_taken", op: "eq", value: "yes" }, mapping: { source: "exams[exam=CUET_UG].roll_number" } },
        { id: "cuet_score", type: "number", label: "CUET (UG) normalised score", visibleIf: { field: "cuet_taken", op: "eq", value: "yes" }, mapping: { source: "exams[exam=CUET_UG].score" }, validation: { min: 0 } },
      ],
    },
    {
      id: "programme_choice",
      title: "Programme selection",
      fields: [
        { id: "programme", type: "select", label: "Programme", required: true, options: [
          { value: "BA_ECO", label: "B.A. (Hons) Economics" },
          { value: "BSC_DS", label: "B.Sc. Data Science" },
          { value: "BCOM", label: "B.Com. (Hons)" },
          { value: "BBA", label: "BBA" },
        ] },
        { id: "maths_in_12", type: "radio", label: "Did you study Mathematics in Class 12?", options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ], visibleIf: { field: "programme", op: "in", value: ["BSC_DS", "BA_ECO"] }, requiredIf: { field: "programme", op: "in", value: ["BSC_DS", "BA_ECO"] } },
        { id: "maths_info", type: "info", label: "Eligibility note", content: "B.Sc. Data Science requires Mathematics in Class 12. Your application can be saved, but may be found ineligible.", visibleIf: { all: [{ field: "programme", op: "eq", value: "BSC_DS" }, { field: "maths_in_12", op: "eq", value: "no" }] } },
        { id: "statement", type: "textarea", label: "Why this programme? (150–300 words)", required: true, validation: { minLength: 300, maxLength: 2500 } },
      ],
    },
    {
      id: "activities",
      title: "Extracurricular achievements",
      fields: [
        {
          id: "activities_list",
          type: "repeater",
          label: "Activities and achievements",
          itemLabel: "activity",
          maxItems: 5,
          mapping: { source: "achievements" },
          fields: [
            { id: "activity_title", type: "text", label: "Title", required: true, mapping: { source: "title" } },
            { id: "activity_level", type: "select", label: "Level", options: [
              { value: "school", label: "School" },
              { value: "district", label: "District" },
              { value: "state", label: "State" },
              { value: "national", label: "National" },
              { value: "international", label: "International" },
            ], mapping: { source: "level" } },
            { id: "activity_year", type: "number", label: "Year", validation: { integer: true, min: 2010, max: 2027 }, mapping: { source: "year" } },
          ],
        },
      ],
    },
    {
      id: "uploads",
      title: "Document uploads",
      fields: [
        { id: "passport_photo", type: "file", label: "Photograph", required: true, document: { category: "photograph" } },
        { id: "marksheet_10", type: "file", label: "Class 10 marksheet", required: true, document: { category: "marksheet_10" } },
        { id: "marksheet_12", type: "file", label: "Class 12 marksheet", document: { category: "marksheet_12" } },
        { id: "category_cert", type: "file", label: "Category certificate", visibleIf: { field: "category", op: "in", value: ["EWS", "OBC_NCL", "SC", "ST"] }, requiredIf: { field: "category", op: "in", value: ["EWS", "OBC_NCL", "SC", "ST"] }, document: { category: "category_certificate" } },
        { id: "income_cert", type: "file", label: "Income certificate", visibleIf: { field: "scholarship_interest", op: "truthy" }, requiredIf: { field: "scholarship_interest", op: "truthy" }, document: { category: "income_certificate" } },
      ],
    },
    {
      id: "declarations",
      title: "Declarations",
      fields: [
        declaration("decl_truth", "I certify that all information is complete and accurate to the best of my knowledge."),
        declaration("decl_rules", "I agree to abide by the rules and code of conduct of the university."),
        { id: "guardian_consent", type: "consent", label: "My parent / guardian has reviewed this application (required if you are under 18)", required: true },
      ],
    },
  ],
};
