-- Multi-Tenant PostgreSQL Extensions and Configuration
-- This script sets up the database for multi-tenancy with SOC2 compliance

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";
CREATE EXTENSION IF NOT EXISTS "pg_buffercache";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create audit schema for SOC2 compliance
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS monitoring;

-- Create audit log table for compliance tracking
CREATE TABLE IF NOT EXISTS audit.audit_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_name VARCHAR(255) NOT NULL,
    event_category VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'INFO',
    actor_id UUID,
    actor_type VARCHAR(20) NOT NULL DEFAULT 'USER',
    organization_id UUID,
    resource_type VARCHAR(100) NOT NULL,
    resource_id UUID NOT NULL,
    action VARCHAR(100) NOT NULL,
    description TEXT,
    details JSONB,
    metadata JSONB,
    ip_address INET,
    user_agent TEXT,
    session_id VARCHAR(255),
    request_id VARCHAR(255),
    compliance_flags TEXT[],
    risk_score INTEGER DEFAULT 0,
    requires_review BOOLEAN DEFAULT FALSE,
    status VARCHAR(20) DEFAULT 'INFO',
    error_message TEXT,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for audit log performance
CREATE INDEX IF NOT EXISTS idx_audit_events_timestamp ON audit.audit_events(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_organization ON audit.audit_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_actor ON audit.audit_events(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_resource ON audit.audit_events(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_category ON audit.audit_events(event_category);
CREATE INDEX IF NOT EXISTS idx_audit_events_severity ON audit.audit_events(severity);
CREATE INDEX IF NOT EXISTS idx_audit_events_compliance ON audit.audit_events USING GIN(compliance_flags);

-- Create monitoring tables
CREATE TABLE IF NOT EXISTS monitoring.query_stats (
    id SERIAL PRIMARY KEY,
    query_hash TEXT NOT NULL,
    query TEXT,
    execution_time_ms DOUBLE PRECISION,
    rows_affected BIGINT,
    organization_id UUID,
    user_id UUID,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_query_stats_timestamp ON monitoring.query_stats(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_query_stats_organization ON monitoring.query_stats(organization_id);
CREATE INDEX IF NOT EXISTS idx_query_stats_hash ON monitoring.query_stats(query_hash);

-- Create tenant isolation function
CREATE OR REPLACE FUNCTION audit.log_event(
    p_event_name VARCHAR(255),
    p_event_category VARCHAR(50),
    p_severity VARCHAR(20),
    p_actor_id UUID,
    p_actor_type VARCHAR(20),
    p_organization_id UUID,
    p_resource_type VARCHAR(100),
    p_resource_id UUID,
    p_action VARCHAR(100),
    p_description TEXT,
    p_details JSONB,
    p_metadata JSONB,
    p_ip_address INET,
    p_user_agent TEXT,
    p_session_id VARCHAR(255),
    p_request_id VARCHAR(255),
    p_compliance_flags TEXT[],
    p_risk_score INTEGER,
    p_requires_review BOOLEAN
) RETURNS UUID AS $$
DECLARE
    audit_id UUID;
BEGIN
    INSERT INTO audit.audit_events (
        event_name,
        event_category,
        severity,
        actor_id,
        actor_type,
        organization_id,
        resource_type,
        resource_id,
        action,
        description,
        details,
        metadata,
        ip_address,
        user_agent,
        session_id,
        request_id,
        compliance_flags,
        risk_score,
        requires_review
    ) VALUES (
        p_event_name,
        p_event_category,
        p_severity,
        p_actor_id,
        p_actor_type,
        p_organization_id,
        p_resource_type,
        p_resource_id,
        p_action,
        p_description,
        p_details,
        p_metadata,
        p_ip_address,
        p_user_agent,
        p_session_id,
        p_request_id,
        p_compliance_flags,
        p_risk_score,
        p_requires_review
    ) RETURNING id INTO audit_id;

    RETURN audit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create tenant context function
CREATE OR REPLACE FUNCTION public.get_tenant_context()
RETURNS TABLE (
    organization_id UUID,
    user_id UUID,
    session_id VARCHAR,
    request_id VARCHAR,
    ip_address INET
) AS $$
BEGIN
    -- This function should be implemented based on your authentication system
    -- For now, return null values - implement based on your auth context
    RETURN QUERY SELECT
        NULL::UUID as organization_id,
        NULL::UUID as user_id,
        NULL::VARCHAR as session_id,
        NULL::VARCHAR as request_id,
        NULL::INET as ip_address;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create Row Level Security policies for tenant isolation
-- Note: These should be applied to each table that requires tenant isolation

-- Create performance monitoring function
CREATE OR REPLACE FUNCTION monitoring.log_query_performance()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO monitoring.query_stats (
        query_hash,
        query,
        execution_time_ms,
        rows_affected,
        organization_id,
        user_id
    ) VALUES (
        encode(digest(TG_ARGV[0], 'sha256'), 'hex'),
        TG_ARGV[0],
        EXTRACT(EPOCH FROM (clock_timestamp() - statement_timestamp())) * 1000,
        CASE WHEN TG_OP = 'INSERT' THEN 1
             WHEN TG_OP = 'UPDATE' THEN 1
             WHEN TG_OP = 'DELETE' THEN 1
             ELSE 0 END,
        NULL, -- organization_id from context
        NULL  -- user_id from context
    );

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Grant necessary permissions
GRANT USAGE ON SCHEMA audit TO PUBLIC;
GRANT USAGE ON SCHEMA monitoring TO PUBLIC;
GRANT SELECT, INSERT ON audit.audit_events TO PUBLIC;
GRANT SELECT, INSERT ON monitoring.query_stats TO PUBLIC;

-- Create default audit events
INSERT INTO audit.audit_events (event_name, event_category, severity, actor_type, resource_type, resource_id, action, description, compliance_flags)
VALUES
    ('database_initialized', 'SYSTEM', 'INFO', 'SYSTEM', 'DATABASE', gen_random_uuid(), 'INITIALIZE', 'Multi-tenant database initialized with audit logging', ARRAY['SOC2', 'COMPLIANCE', 'AUDIT']),
    ('extensions_enabled', 'SYSTEM', 'INFO', 'SYSTEM', 'DATABASE', gen_random_uuid(), 'CONFIGURE', 'Required PostgreSQL extensions enabled for multi-tenancy', ARRAY['PERFORMANCE', 'MONITORING'])
ON CONFLICT DO NOTHING;