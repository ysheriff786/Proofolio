export interface User {
  id: string
  email: string
  full_name: string
  is_demo: boolean
  created_at: string
}

export interface Profile {
  full_name: string
  email: string
  headline: string
  bio: string
  university: string
  degree: string
  graduation_year: number | null
  location: string
  phone: string
  linkedin_url: string
  github_url: string
  target_role_slug: string | null
  target_role_name: string | null
  is_demo: boolean
  created_at: string
}

export interface CertSkill {
  id: string
  name: string
  category: string
  source: string
}

export interface ExtractedFields {
  student_name: string
  title: string
  organization: string
  issue_date: string | null
  category: string
  description: string
  skills: string[]
}

export interface ExtractedData {
  raw_text: string
  extracted_json: Partial<ExtractedFields>
  ai_status: string
  model_used: string
  error_message: string
  updated_at: string
}

export interface Certificate {
  id: string
  title: string
  organization: string
  issue_date: string | null
  category: string
  description: string
  file_name: string
  mime_type: string
  file_size: number
  extraction_status: string
  data_source: string
  verification_status: string
  student_confirmed_at: string | null
  is_public: boolean
  created_at: string
  updated_at: string
  skills: CertSkill[]
  extracted?: ExtractedData | null
}

export interface CertificateList {
  items: Certificate[]
  total: number
}

export interface MessageOut {
  message: string
}

export interface ProcessResult {
  certificate_id: string
  extraction_status: string
  ai_status: string
  raw_text: string
  extracted: ExtractedFields
  model_used: string
  error_message: string
  manual_required: boolean
}

export interface DashboardData {
  stats: {
    total_certificates: number
    workshops: number
    internships: number
    skills_count: number
    categories_count: number
    confirmed_count: number
    needs_review_count: number
    public_certificates: number
  }
  recent_certificates: Certificate[]
  category_distribution: { category: string; count: number }[]
  timeline: { month: string; certificates: number }[]
  skill_analytics: { category: string; skills: number }[]
  top_skills: { name: string; certificate_count: number }[]
  verification_breakdown: { status: string; label: string; count: number }[]
  extraction_breakdown: { status: string; label: string; count: number }[]
  career_preview: {
    role_slug: string
    role_name: string
    coverage: number
    evidenced_count: number
    required_count: number
    formula: string
    is_target_role: boolean
    missing_preview: { skill_id: string; name: string; category: string; recommendation: string }[]
    top_matches: { slug: string; name: string; coverage: number; evidenced_count: number; required_count: number }[]
  } | null
  portfolio: { slug: string; is_public: boolean; selected_count: number }
  disclaimer: string
}

export interface SkillEvidence {
  id: string
  title: string
  organization: string
  issue_date: string | null
  category: string
  source: string
}

export interface SkillItem {
  id: string
  name: string
  category: string
  description: string
  certificates: SkillEvidence[]
}

export interface SkillList {
  items: SkillItem[]
  total: number
  disclaimer: string
}

export interface RoleSkill {
  id: string
  name: string
  category: string
}

export interface CareerRole {
  id: string
  slug: string
  name: string
  description: string
  icon: string
  required_skills: RoleSkill[]
}

export interface CareerAnalysis {
  role: CareerRole
  required_count: number
  evidenced_count: number
  coverage: number
  formula: string
  evidenced: { skill_id: string; name: string; category: string; certificates: SkillEvidence[] }[]
  missing: { skill_id: string; name: string; category: string; recommendation: string }[]
  learning_areas: { category: string; skills: string[] }[]
  supporting_certificates: {
    id: string
    title: string
    organization: string
    issue_date: string | null
    category: string
    skills: string[]
  }[]
  recommendations: { id: string; title: string; body: string; skill: string; priority: number }[]
  generated_at: string
}

export interface Portfolio {
  id: string
  slug: string
  headline: string
  bio: string
  is_public: boolean
  updated_at: string
  certificates: Certificate[]
}

export interface PublicPortfolio {
  slug: string
  full_name: string
  headline: string
  bio: string
  skills: { name: string; category: string; certificate_count: number }[]
  certificates: {
    id: string
    title: string
    organization: string
    issue_date: string | null
    category: string
    description: string
    skills: string[]
    verification_status: string
  }[]
  disclaimer: string
  updated_at: string
}

export interface ResumeAchievement {
  certificate_id: string
  title: string
  organization: string
  issue_date: string | null
  bullet: string
}

export interface ResumeDocument {
  generated_by: 'gemini' | 'template'
  summary: string
  achievements: ResumeAchievement[]
  skills: string[]
}

export interface ResumeData extends ResumeDocument {
  full_name: string
  headline: string
  email: string
  phone: string
  location: string
  linkedin_url: string
  github_url: string
  role_name: string | null
  role_slug: string | null
}
