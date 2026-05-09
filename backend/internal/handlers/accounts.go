package handlers

import (
	"context"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/Patrick2402/helixs/internal/aws"
	"github.com/Patrick2402/helixs/internal/analysis"
	"github.com/Patrick2402/helixs/internal/models"
)

type AddAccountRequest struct {
	AccountID  string `json:"account_id" binding:"required"`
	RoleARN    string `json:"role_arn" binding:"required"`
	ExternalID string `json:"external_id"`
	Alias      string `json:"alias"`
}

type ScanResult struct {
	Snapshot *models.IAMSnapshot `json:"snapshot"`
	Findings []models.Finding    `json:"findings"`
	ScannedAt time.Time          `json:"scanned_at"`
}

func VerifyAccount(c *gin.Context) {
	var req AddAccountRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	collector, err := aws.NewCollector(ctx, req.RoleARN, req.ExternalID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cannot assume role: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"account_id": collector.AccountID(),
		"status":     "connected",
	})
}

func ScanAccount(c *gin.Context) {
	var req struct {
		RoleARN    string `json:"role_arn" binding:"required"`
		ExternalID string `json:"external_id"`
		AccountDBID string `json:"account_db_id" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	collector, err := aws.NewCollector(ctx, req.RoleARN, req.ExternalID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "cannot connect to AWS: " + err.Error()})
		return
	}

	snapshot, err := collector.CollectAll(ctx)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "collection failed: " + err.Error()})
		return
	}
	snapshot.ScannedAt = time.Now()

	var findings []models.Finding
	findings = append(findings, analysis.AnalyzeEscalation(snapshot, req.AccountDBID)...)
	findings = append(findings, analysis.AnalyzeOverpermissive(snapshot, req.AccountDBID)...)
	findings = append(findings, analysis.AnalyzeMissingMFA(snapshot, req.AccountDBID)...)
	findings = append(findings, analysis.AnalyzeUnusedRoles(snapshot, req.AccountDBID, req.RoleARN)...)
	findings = append(findings, analysis.AnalyzeDirectAdminAttachment(snapshot, req.AccountDBID)...)

	c.JSON(http.StatusOK, ScanResult{
		Snapshot:  snapshot,
		Findings:  findings,
		ScannedAt: snapshot.ScannedAt,
	})
}
