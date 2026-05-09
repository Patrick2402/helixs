package aws

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials/stscreds"
	"github.com/aws/aws-sdk-go-v2/service/iam"
	"github.com/aws/aws-sdk-go-v2/service/sts"
	"github.com/Patrick2402/helixs/internal/models"
)

type Collector struct {
	iamClient *iam.Client
	accountID string
}

func NewCollector(ctx context.Context, roleARN, externalID string) (*Collector, error) {
	cfg, err := config.LoadDefaultConfig(ctx)
	if err != nil {
		return nil, fmt.Errorf("load aws config: %w", err)
	}

	stsClient := sts.NewFromConfig(cfg)
	provider := stscreds.NewAssumeRoleProvider(stsClient, roleARN, func(o *stscreds.AssumeRoleOptions) {
		if externalID != "" {
			o.ExternalID = aws.String(externalID)
		}
		o.RoleSessionName = "helixs-scanner"
	})

	assumedCfg, err := config.LoadDefaultConfig(ctx, config.WithCredentialsProvider(provider))
	if err != nil {
		return nil, fmt.Errorf("assume role: %w", err)
	}

	callerIdentity, err := sts.NewFromConfig(assumedCfg).GetCallerIdentity(ctx, &sts.GetCallerIdentityInput{})
	if err != nil {
		return nil, fmt.Errorf("verify assumed role: %w", err)
	}

	return &Collector{
		iamClient: iam.NewFromConfig(assumedCfg),
		accountID: aws.ToString(callerIdentity.Account),
	}, nil
}

func (c *Collector) AccountID() string {
	return c.accountID
}

func (c *Collector) CollectUsers(ctx context.Context) ([]models.IAMUser, error) {
	var users []models.IAMUser
	paginator := iam.NewListUsersPaginator(c.iamClient, &iam.ListUsersInput{})

	for paginator.HasMorePages() {
		page, err := paginator.NextPage(ctx)
		if err != nil {
			return nil, fmt.Errorf("list users: %w", err)
		}

		for _, u := range page.Users {
			user := models.IAMUser{
				ARN:              aws.ToString(u.Arn),
				UserName:         aws.ToString(u.UserName),
				UserID:           aws.ToString(u.UserId),
				PasswordLastUsed: u.PasswordLastUsed,
			}

			attached, err := c.getUserAttachedPolicies(ctx, aws.ToString(u.UserName))
			if err == nil {
				user.AttachedPolicies = attached
			}

			groups, err := c.getUserGroups(ctx, aws.ToString(u.UserName))
			if err == nil {
				user.Groups = groups
			}

			mfaDevices, err := c.iamClient.ListMFADevices(ctx, &iam.ListMFADevicesInput{
				UserName: u.UserName,
			})
			if err == nil {
				user.HasMFA = len(mfaDevices.MFADevices) > 0
			}

			users = append(users, user)
		}
	}

	return users, nil
}

func (c *Collector) CollectRoles(ctx context.Context) ([]models.IAMRole, error) {
	var roles []models.IAMRole
	paginator := iam.NewListRolesPaginator(c.iamClient, &iam.ListRolesInput{})

	for paginator.HasMorePages() {
		page, err := paginator.NextPage(ctx)
		if err != nil {
			return nil, fmt.Errorf("list roles: %w", err)
		}

		for _, r := range page.Roles {
			role := models.IAMRole{
				ARN:         aws.ToString(r.Arn),
				RoleName:    aws.ToString(r.RoleName),
				RoleID:      aws.ToString(r.RoleId),
				TrustPolicy: aws.ToString(r.AssumeRolePolicyDocument),
			}

			if r.RoleLastUsed != nil && r.RoleLastUsed.LastUsedDate != nil {
				role.LastUsed = r.RoleLastUsed.LastUsedDate
			} else {
				// ListRoles sometimes omits LastUsedDate — fall back to GetRole
				if out, err := c.iamClient.GetRole(ctx, &iam.GetRoleInput{RoleName: r.RoleName}); err == nil {
					if out.Role.RoleLastUsed != nil {
						role.LastUsed = out.Role.RoleLastUsed.LastUsedDate
					}
				}
			}

			attached, err := c.getRoleAttachedPolicies(ctx, aws.ToString(r.RoleName))
			if err == nil {
				role.AttachedPolicies = attached
			}

			roles = append(roles, role)
		}
	}

	return roles, nil
}

func (c *Collector) CollectPolicies(ctx context.Context) ([]models.IAMPolicy, error) {
	var policies []models.IAMPolicy
	paginator := iam.NewListPoliciesPaginator(c.iamClient, &iam.ListPoliciesInput{
		Scope: "Local",
	})

	for paginator.HasMorePages() {
		page, err := paginator.NextPage(ctx)
		if err != nil {
			return nil, fmt.Errorf("list policies: %w", err)
		}

		for _, p := range page.Policies {
			version, err := c.iamClient.GetPolicyVersion(ctx, &iam.GetPolicyVersionInput{
				PolicyArn: p.Arn,
				VersionId: p.DefaultVersionId,
			})

			doc := ""
			if err == nil {
				doc = aws.ToString(version.PolicyVersion.Document)
			}

			policies = append(policies, models.IAMPolicy{
				ARN:          aws.ToString(p.Arn),
				PolicyName:   aws.ToString(p.PolicyName),
				PolicyID:     aws.ToString(p.PolicyId),
				Document:     doc,
				IsAWSManaged: false,
			})
		}
	}

	return policies, nil
}

func (c *Collector) CollectGroups(ctx context.Context) ([]models.IAMGroup, error) {
	var groups []models.IAMGroup
	paginator := iam.NewListGroupsPaginator(c.iamClient, &iam.ListGroupsInput{})

	for paginator.HasMorePages() {
		page, err := paginator.NextPage(ctx)
		if err != nil {
			return nil, fmt.Errorf("list groups: %w", err)
		}

		for _, g := range page.Groups {
			group := models.IAMGroup{
				ARN:       aws.ToString(g.Arn),
				GroupName: aws.ToString(g.GroupName),
				GroupID:   aws.ToString(g.GroupId),
			}

			attached, err := c.getGroupAttachedPolicies(ctx, aws.ToString(g.GroupName))
			if err == nil {
				group.AttachedPolicies = attached
			}

			members, err := c.getGroupMembers(ctx, aws.ToString(g.GroupName))
			if err == nil {
				group.Members = members
			}

			groups = append(groups, group)
		}
	}

	return groups, nil
}

func (c *Collector) getUserAttachedPolicies(ctx context.Context, userName string) ([]string, error) {
	var arns []string
	paginator := iam.NewListAttachedUserPoliciesPaginator(c.iamClient, &iam.ListAttachedUserPoliciesInput{
		UserName: aws.String(userName),
	})
	for paginator.HasMorePages() {
		page, err := paginator.NextPage(ctx)
		if err != nil {
			return nil, err
		}
		for _, p := range page.AttachedPolicies {
			arns = append(arns, aws.ToString(p.PolicyArn))
		}
	}
	return arns, nil
}

func (c *Collector) getRoleAttachedPolicies(ctx context.Context, roleName string) ([]string, error) {
	var arns []string
	paginator := iam.NewListAttachedRolePoliciesPaginator(c.iamClient, &iam.ListAttachedRolePoliciesInput{
		RoleName: aws.String(roleName),
	})
	for paginator.HasMorePages() {
		page, err := paginator.NextPage(ctx)
		if err != nil {
			return nil, err
		}
		for _, p := range page.AttachedPolicies {
			arns = append(arns, aws.ToString(p.PolicyArn))
		}
	}
	return arns, nil
}

func (c *Collector) getGroupAttachedPolicies(ctx context.Context, groupName string) ([]string, error) {
	var arns []string
	paginator := iam.NewListAttachedGroupPoliciesPaginator(c.iamClient, &iam.ListAttachedGroupPoliciesInput{
		GroupName: aws.String(groupName),
	})
	for paginator.HasMorePages() {
		page, err := paginator.NextPage(ctx)
		if err != nil {
			return nil, err
		}
		for _, p := range page.AttachedPolicies {
			arns = append(arns, aws.ToString(p.PolicyArn))
		}
	}
	return arns, nil
}

func (c *Collector) getUserGroups(ctx context.Context, userName string) ([]string, error) {
	var groupNames []string
	paginator := iam.NewListGroupsForUserPaginator(c.iamClient, &iam.ListGroupsForUserInput{
		UserName: aws.String(userName),
	})
	for paginator.HasMorePages() {
		page, err := paginator.NextPage(ctx)
		if err != nil {
			return nil, err
		}
		for _, g := range page.Groups {
			groupNames = append(groupNames, aws.ToString(g.GroupName))
		}
	}
	return groupNames, nil
}

func (c *Collector) getGroupMembers(ctx context.Context, groupName string) ([]string, error) {
	out, err := c.iamClient.GetGroup(ctx, &iam.GetGroupInput{
		GroupName: aws.String(groupName),
	})
	if err != nil {
		return nil, err
	}
	var members []string
	for _, u := range out.Users {
		members = append(members, aws.ToString(u.UserName))
	}
	return members, nil
}

func (c *Collector) CollectAll(ctx context.Context) (*models.IAMSnapshot, error) {
	users, err := c.CollectUsers(ctx)
	if err != nil {
		return nil, fmt.Errorf("collect users: %w", err)
	}

	roles, err := c.CollectRoles(ctx)
	if err != nil {
		return nil, fmt.Errorf("collect roles: %w", err)
	}

	policies, err := c.CollectPolicies(ctx)
	if err != nil {
		return nil, fmt.Errorf("collect policies: %w", err)
	}

	groups, err := c.CollectGroups(ctx)
	if err != nil {
		return nil, fmt.Errorf("collect groups: %w", err)
	}

	_ = json.Marshal // imported for future use

	return &models.IAMSnapshot{
		AccountID: c.accountID,
		Users:     users,
		Roles:     roles,
		Policies:  policies,
		Groups:    groups,
	}, nil
}
