import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { trpc } from "@/utils/trpc";
import { ArrowLeft, ArrowRight, Building2, Users, Settings, CheckCircle } from "lucide-react";
import React from "react";

export const Route = createFileRoute("/onboarding")({
  component: OnboardingFlow,
  beforeLoad: ({ context }) => {
    // This route should only be accessible to users who don't have an organization yet
    return {};
  },
});

interface OnboardingData {
  organization: {
    name: string;
    slug: string;
    description: string;
    domain?: string;
    industry?: string;
    companySize?: string;
  };
  team: {
    name: string;
    description: string;
  };
  preferences: {
    notifications: boolean;
    analytics: boolean;
  };
}

function OnboardingFlow() {
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(1);
  const [onboardingData, setOnboardingData] = useState<OnboardingData>({
    organization: {
      name: "",
      slug: "",
      description: "",
      domain: "",
      industry: "",
      companySize: "",
    },
    team: {
      name: "",
      description: "",
    },
    preferences: {
      notifications: true,
      analytics: true,
    },
  });

  const createOrganizationMutation = useMutation(
    trpc.onboarding.createOrganization.mutationOptions({
      onSuccess: (data) => {
        toast.success("Organization created successfully!");
        navigate({ to: "/dashboard" });
      },
      onError: (error: any) => {
        toast.error(error.message || "Failed to create organization");
      },
    })
  );

  const updateOnboardingData = (section: keyof OnboardingData, data: any) => {
    setOnboardingData(prev => ({
      ...prev,
      [section]: { ...prev[section], ...data }
    }));
  };

  const nextStep = () => {
    if (currentStep < 4) {
      setCurrentStep(currentStep + 1);
    }
  };

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = () => {
    createOrganizationMutation.mutate({
      name: onboardingData.organization.name,
      slug: onboardingData.organization.slug,
      description: onboardingData.organization.description,
      domain: onboardingData.organization.domain,
      industry: onboardingData.organization.industry,
      companySize: onboardingData.organization.companySize as any,
    });
  };

  const steps = [
    { id: 1, title: "Organization Details", icon: Building2 },
    { id: 2, title: "Team Setup", icon: Users },
    { id: 3, title: "Preferences", icon: Settings },
    { id: 4, title: "Complete", icon: CheckCircle },
  ];

  const progress = (currentStep / steps.length) * 100;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="flex items-center justify-center space-x-2">
            <Building2 className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">Welcome to Enterprise Platform</h1>
          </div>
          <p className="text-muted-foreground">
            Let's set up your organization and get you started
          </p>
        </div>

        {/* Progress */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Step {currentStep} of {steps.length}</span>
            <span>{Math.round(progress)}% Complete</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        {/* Step Content */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              {(() => {
                const IconComponent = steps[currentStep - 1].icon;
                return <IconComponent className="h-5 w-5" />;
              })()}
              <span>{steps[currentStep - 1].title}</span>
            </CardTitle>
            <CardDescription>
              {currentStep === 1 && "Tell us about your organization"}
              {currentStep === 2 && "Set up your first team"}
              {currentStep === 3 && "Configure your preferences"}
              {currentStep === 4 && "Review and complete setup"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {currentStep === 1 && (
              <OrganizationStep
                data={onboardingData.organization}
                onChange={(data) => updateOnboardingData("organization", data)}
              />
            )}
            {currentStep === 2 && (
              <TeamStep
                data={onboardingData.team}
                onChange={(data) => updateOnboardingData("team", data)}
              />
            )}
            {currentStep === 3 && (
              <PreferencesStep
                data={onboardingData.preferences}
                onChange={(data) => updateOnboardingData("preferences", data)}
              />
            )}
            {currentStep === 4 && (
              <ReviewStep
                data={onboardingData}
                onSubmit={handleSubmit}
                isLoading={createOrganizationMutation.isPending}
              />
            )}
          </CardContent>
        </Card>

        {/* Navigation */}
        <div className="flex justify-between">
          <Button
            variant="outline"
            onClick={prevStep}
            disabled={currentStep === 1}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Previous
          </Button>

          {currentStep < 4 ? (
            <Button onClick={nextStep}>
              Next
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function OrganizationStep({ data, onChange }: { data: any; onChange: (data: any) => void }) {
  const generateSlug = (name: string) => {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .trim();
  };

  const handleNameChange = (name: string) => {
    onChange({
      ...data,
      name,
      slug: generateSlug(name),
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="org-name">Organization Name *</Label>
        <Input
          id="org-name"
          placeholder="Acme Corporation"
          value={data.name}
          onChange={(e) => handleNameChange(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="org-slug">Organization Slug *</Label>
        <Input
          id="org-slug"
          placeholder="acme-corp"
          value={data.slug}
          onChange={(e) => onChange({ ...data, slug: e.target.value })}
        />
        <p className="text-sm text-muted-foreground">
          This will be used in your organization's URL
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="org-description">Description</Label>
        <Textarea
          id="org-description"
          placeholder="Brief description of your organization"
          value={data.description}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange({ ...data, description: e.target.value })}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="org-domain">Domain (Optional)</Label>
          <Input
            id="org-domain"
            placeholder="https://acme.com"
            value={data.domain}
            onChange={(e) => onChange({ ...data, domain: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="org-industry">Industry</Label>
          <Select
            value={data.industry}
            onValueChange={(value: string) => onChange({ ...data, industry: value })}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select industry" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="technology">Technology</SelectItem>
              <SelectItem value="healthcare">Healthcare</SelectItem>
              <SelectItem value="finance">Finance</SelectItem>
              <SelectItem value="retail">Retail</SelectItem>
              <SelectItem value="manufacturing">Manufacturing</SelectItem>
              <SelectItem value="education">Education</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="company-size">Company Size</Label>
        <Select
          value={data.companySize}
          onValueChange={(value: string) => onChange({ ...data, companySize: value })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select company size" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1-10">1-10 employees</SelectItem>
            <SelectItem value="11-50">11-50 employees</SelectItem>
            <SelectItem value="51-200">51-200 employees</SelectItem>
            <SelectItem value="201-1000">201-1000 employees</SelectItem>
            <SelectItem value="1000+">1000+ employees</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function TeamStep({ data, onChange }: { data: any; onChange: (data: any) => void }) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="team-name">Team Name *</Label>
        <Input
          id="team-name"
          placeholder="Engineering"
          value={data.name}
          onChange={(e) => onChange({ ...data, name: e.target.value })}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="team-description">Description</Label>
        <Textarea
          id="team-description"
          placeholder="Brief description of this team"
          value={data.description}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange({ ...data, description: e.target.value })}
        />
      </div>

      <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg">
        <h4 className="font-medium text-blue-900 dark:text-blue-100">Default Team</h4>
        <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
          This will be your organization's default team where all new members will be added initially.
        </p>
      </div>
    </div>
  );
}

function PreferencesStep({ data, onChange }: { data: any; onChange: (data: any) => void }) {
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label>Email Notifications</Label>
            <p className="text-sm text-muted-foreground">
              Receive notifications about important updates
            </p>
          </div>
          <Button
            variant={data.notifications ? "default" : "outline"}
            size="sm"
            onClick={() => onChange({ ...data, notifications: !data.notifications })}
          >
            {data.notifications ? "Enabled" : "Disabled"}
          </Button>
        </div>

        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label>Analytics Tracking</Label>
            <p className="text-sm text-muted-foreground">
              Help us improve by sharing anonymous usage data
            </p>
          </div>
          <Button
            variant={data.analytics ? "default" : "outline"}
            size="sm"
            onClick={() => onChange({ ...data, analytics: !data.analytics })}
          >
            {data.analytics ? "Enabled" : "Disabled"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ReviewStep({ data, onSubmit, isLoading }: { data: OnboardingData; onSubmit: () => void; isLoading: boolean }) {
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>
          <h4 className="font-medium">Organization Details</h4>
          <div className="mt-2 space-y-2 text-sm">
            <div><strong>Name:</strong> {data.organization.name}</div>
            <div><strong>Slug:</strong> {data.organization.slug}</div>
            <div><strong>Description:</strong> {data.organization.description || "None"}</div>
            <div><strong>Industry:</strong> {data.organization.industry || "Not specified"}</div>
            <div><strong>Size:</strong> {data.organization.companySize || "Not specified"}</div>
          </div>
        </div>

        <div>
          <h4 className="font-medium">Team Setup</h4>
          <div className="mt-2 space-y-2 text-sm">
            <div><strong>Team Name:</strong> {data.team.name}</div>
            <div><strong>Description:</strong> {data.team.description || "None"}</div>
          </div>
        </div>

        <div>
          <h4 className="font-medium">Preferences</h4>
          <div className="mt-2 space-y-2 text-sm">
            <div><strong>Email Notifications:</strong> {data.preferences.notifications ? "Enabled" : "Disabled"}</div>
            <div><strong>Analytics Tracking:</strong> {data.preferences.analytics ? "Enabled" : "Disabled"}</div>
          </div>
        </div>
      </div>

      <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg">
        <div className="flex items-center space-x-2">
          <CheckCircle className="h-5 w-5 text-green-600" />
          <div>
            <h4 className="font-medium text-green-900 dark:text-green-100">Ready to Complete</h4>
            <p className="text-sm text-green-700 dark:text-green-300">
              Your organization will be created with the details above. You can modify these settings later.
            </p>
          </div>
        </div>
      </div>

      <Button
        onClick={onSubmit}
        disabled={isLoading}
        className="w-full"
        size="lg"
      >
        {isLoading ? "Creating Organization..." : "Complete Setup"}
      </Button>
    </div>
  );
}