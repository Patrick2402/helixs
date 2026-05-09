package models

import "time"

type Organization struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"created_at"`
}

type AWSAccount struct {
	ID             string    `json:"id"`
	OrgID          string    `json:"org_id"`
	AccountID      string    `json:"account_id"`
	AccountAlias   string    `json:"account_alias"`
	RoleARN        string    `json:"role_arn"`
	ExternalID     string    `json:"external_id"`
	Status         string    `json:"status"` // active, error, pending
	LastScannedAt  *time.Time `json:"last_scanned_at"`
	CreatedAt      time.Time `json:"created_at"`
}

type Finding struct {
	ID          string    `json:"id"`
	AccountID   string    `json:"account_id"`
	OrgID       string    `json:"org_id"`
	Type        string    `json:"type"`       // PRIV_ESC, UNUSED_PERM, OVERPERMISSIVE, PUBLIC_RESOURCE
	Severity    string    `json:"severity"`   // CRITICAL, HIGH, MEDIUM, LOW
	Title       string    `json:"title"`
	Description string    `json:"description"`
	Resource    string    `json:"resource"`   // ARN of affected resource
	Metadata    any       `json:"metadata"`
	Status      string    `json:"status"`     // open, resolved, suppressed
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type IAMSnapshot struct {
	ID        string    `json:"id"`
	AccountID string    `json:"account_id"`
	Users     []IAMUser `json:"users"`
	Roles     []IAMRole `json:"roles"`
	Policies  []IAMPolicy `json:"policies"`
	Groups    []IAMGroup `json:"groups"`
	ScannedAt time.Time `json:"scanned_at"`
}

type IAMUser struct {
	ARN             string   `json:"arn"`
	UserName        string   `json:"username"`
	UserID          string   `json:"user_id"`
	AttachedPolicies []string `json:"attached_policies"`
	Groups          []string `json:"groups"`
	InlinePolicies  []string `json:"inline_policies"`
	HasMFA          bool     `json:"has_mfa"`
	LastActive      *time.Time `json:"last_active"`
	PasswordLastUsed *time.Time `json:"password_last_used"`
}

type IAMRole struct {
	ARN              string   `json:"arn"`
	RoleName         string   `json:"role_name"`
	RoleID           string   `json:"role_id"`
	TrustPolicy      string   `json:"trust_policy"`
	AttachedPolicies []string `json:"attached_policies"`
	InlinePolicies   []string `json:"inline_policies"`
	LastUsed         *time.Time `json:"last_used"`
}

type IAMPolicy struct {
	ARN         string `json:"arn"`
	PolicyName  string `json:"policy_name"`
	PolicyID    string `json:"policy_id"`
	Document    string `json:"document"`
	IsAWSManaged bool  `json:"is_aws_managed"`
}

type IAMGroup struct {
	ARN              string   `json:"arn"`
	GroupName        string   `json:"group_name"`
	GroupID          string   `json:"group_id"`
	AttachedPolicies []string `json:"attached_policies"`
	Members          []string `json:"members"`
}
