export interface User {
  id: string
  email: string
  full_name: string
  is_demo: boolean
  role: 'student' | 'admin'
  is_active: boolean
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
  career_interests: string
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

export interface PortfolioVisibility {
  show_about: boolean
  show_education: boolean
  show_skills: boolean
  show_certificates: boolean
  show_github: boolean
  show_linkedin: boolean
  show_timeline: boolean
  show_location: boolean
}

export interface Portfolio extends PortfolioVisibility {
  id: string
  slug: string
  headline: string
  bio: string
  is_public: boolean
  updated_at: string
  certificates: Certificate[]
}

export interface PublicTimelineItem {
  title: string
  organization: string
  issue_date: string | null
  category: string
}

export interface PublicPortfolio {
  slug: string
  full_name: string
  headline: string
  bio: string
  location: string
  university: string
  degree: string
  graduation_year: number | null
  career_interests: string
  github_url: string
  linkedin_url: string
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
  timeline: PublicTimelineItem[]
  has_resume: boolean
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

// ---------------------------------------------------------------- admin portal

export interface AuditUserRef {
  id: string
  full_name: string
  email: string
}

export interface AuditLog {
  id: string
  action: string
  admin: AuditUserRef | null
  target_user: AuditUserRef | null
  metadata: Record<string, unknown>
  created_at: string
}

export interface AdminUser {
  id: string
  email: string
  full_name: string
  role: string
  is_active: boolean
  is_demo: boolean
  created_at: string
  certificate_count: number
  portfolio_slug: string | null
  portfolio_public: boolean
}

export interface AdminUsersOut {
  items: AdminUser[]
  total: number
  page: number
  per_page: number
  pages: number
}

export interface AdminProfile {
  headline: string
  bio: string
  university: string
  degree: string
  graduation_year: number | null
  location: string
  phone: string
  linkedin_url: string
  github_url: string
  career_interests: string
  target_role_name: string | null
}

export interface AdminCertificate {
  id: string
  title: string
  organization: string
  issue_date: string | null
  category: string
  verification_status: string
  is_public: boolean
  created_at: string
}

export interface AdminPortfolio {
  slug: string
  headline: string
  bio: string
  is_public: boolean
  selected_count: number
  updated_at: string
}

export interface AdminUserDetail {
  user: AdminUser
  profile: AdminProfile | null
  certificates: AdminCertificate[]
  portfolio: AdminPortfolio | null
}

export interface AdminMetrics {
  total_students: number
  active_students: number
  suspended_students: number
  total_certificates: number
  published_portfolios: number
  confirmed_certificates: number
  registrations_trend: { date: string; count: number }[]
  verification_breakdown: { status: string; label: string; count: number }[]
  recent_registrations: {
    id: string
    full_name: string
    email: string
    is_active: boolean
    created_at: string
  }[]
  recent_activities: AuditLog[]
}

export interface AdminActivityOut {
  items: AuditLog[]
  total: number
  page: number
  per_page: number
  pages: number
}

export interface AdminSettings {
  app_name: string
  environment: string
  demo_mode: boolean
  storage_backend: string
  ai_configured: boolean
  session_ttl_minutes: number
  signed_url_ttl_seconds: number
  database_engine: string
}
