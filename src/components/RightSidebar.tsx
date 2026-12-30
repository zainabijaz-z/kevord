import React from 'react';
import type {NavTab, UserProfile} from '../types';
import {PassportCard} from './PassportCard';

interface RightSidebarProps {
  activeTab: NavTab;
  profile: UserProfile;
  onVerifyPassport: () => void;
  onAdminUpdateBadges?: (
    userId: string,
    badges: {
      isOwner?: boolean;
      isManager?: boolean;
      isAdmin?: boolean;
      isInstructor?: boolean;
      isVerified?: boolean;
      passportType?: 'talent' | 'employer' | 'both' | null;
      hasSilverPassport?: boolean;
      hasGoldenPassport?: boolean;
    }
  ) => Promise<void> | void;
  updatingBadges?: boolean;
}

export const RightSidebarContent: React.FC<RightSidebarProps> = ({
  activeTab,
  profile,
  onVerifyPassport,
  onAdminUpdateBadges,
  updatingBadges = false,
}) => {
  if (activeTab !== 'home') {
    return null;
  }

  // Avoid flashing placeholder/default E-Passport biodata before real profile is loaded
  if (!profile.id && !profile.fullName) {
    return (
      <div
        className="flex min-h-0 flex-1 flex-col rounded-[18px] border border-[#E2E8F0] bg-[#F8FAFC] lg:h-full"
        aria-hidden="true"
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:h-full">
      <PassportCard
        profile={profile}
        onVerifyClick={onVerifyPassport}
        onAdminUpdateBadges={onAdminUpdateBadges}
        updatingBadges={updatingBadges}
        className="min-h-0 flex-1 lg:h-full"
      />
    </div>
  );
};

export const RightSidebar: React.FC<RightSidebarProps> = (props) => {
  if (props.activeTab !== 'home') {
    return null;
  }

  return (
    <aside
      aria-label="Right sidebar"
      className="hidden lg:fixed lg:inset-y-0 lg:right-0 lg:z-30 lg:flex lg:w-[290px] xl:w-[300px] lg:flex-col overflow-hidden border-l border-[#E2E8F0] bg-white p-3.5"
    >
      <RightSidebarContent {...props} />
    </aside>
  );
};
