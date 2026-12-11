import React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog';

type InactiveSubjectDialogProps = {
  subjectName: string | null;
  onOpenChange: (open: boolean) => void;
};

export const InactiveSubjectDialog: React.FC<InactiveSubjectDialogProps> = ({
  subjectName,
  onOpenChange,
}) => (
  <AlertDialog open={subjectName !== null} onOpenChange={onOpenChange}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Subject unavailable</AlertDialogTitle>
        <AlertDialogDescription>
          Admin has inactivated {subjectName}.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogAction>Got it</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
