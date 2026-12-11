import { createBrowserRouter } from "react-router";
import { RootLayout } from "./components/RootLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { ClassesPage } from "./components/ClassesPage";
import { SubjectSelectionPage } from "./components/SubjectSelectionPage";
import { SubjectPage } from "./components/SubjectPage";
import { TopicListPage } from "./components/TopicListPage";
import { ChapterEditor } from "./components/ChapterEditor";
import { ChapterPlanDetail } from "./components/ChapterPlanDetail";
import { PracticeDetail } from "./components/PracticeDetail";
import { ResourceDetail } from "./components/ResourceDetail";
import { MeetPage } from "./components/MeetPage";
import { StudentDetailPage } from "./components/StudentDetailPage";
import { QuizListPage } from "./components/QuizListPage";
import { ImportUnitsPage } from "./components/ImportUnitsPage";
import { ImportPartsPage } from "./components/ImportPartsPage";
import { ImportPracticeQuestionsPage } from "./components/ImportPracticeQuestionsPage";
import { ImportResourcesPage } from "./components/ImportResourcesPage";
import { QuizAuthorPage } from "./components/QuizAuthorPage";
import { ImportQuizQuestionsPage } from "./components/ImportQuizQuestionsPage";
import { QuizResultsPage } from "./components/QuizResultsPage";
import { QuizStudentReviewPage } from "./components/QuizStudentReviewPage";
import { SubjectStudentsPage } from "./components/SubjectStudentsPage";
import { SchedulePage } from "./components/SchedulePage";
import { SubjectLeaderboardPage } from "./components/SubjectLeaderboardPage";
import { ProfilePage } from "./components/ProfilePage";
import { SignInPage } from "./components/SignInPage";
import { ForceChangePasswordPage } from "./components/ForceChangePasswordPage";
import { BibliographyPage } from "./components/BibliographyPage";
import { PresentationPage } from "./components/PresentationPage";
import { PresentationFramePage } from "./components/PresentationFramePage";
import { PresenterPage } from "./components/PresenterPage";
import { StandalonePracticePage } from "./components/StandalonePracticePage";
import { DemoTopicListPage } from "./components/DemoTopicListPage";
import { BibliographyAuthorPage } from "./components/BibliographyAuthorPage";
import { ImportBibliographyJsonPage } from "./components/ImportBibliographyJsonPage";
import { ImportObjectivesPage } from "./components/ImportObjectivesPage";
import { ObjectivesPage } from "./components/ObjectivesPage";
import { ImportObjectiveOverviewPage } from "./components/ImportObjectiveOverviewPage";
import { ImportObjectiveImagePage } from "./components/ImportObjectiveImagePage";
import { ImportCheckpointPage } from "./components/ImportCheckpointPage";
import { ImportReadPage } from "./components/ImportReadPage";
import { QuizBankPage } from "./components/QuizBankPage";
import { ImportQuizBankPage } from "./components/ImportQuizBankPage";
import { ResourcePreviewPage } from "./components/ResourcePreviewPage";
import { QuestionPreviewPage } from "./components/QuestionPreviewPage";
import { ClassesGroupedPage } from "./components/ClassesGroupedPage";
import { ClassSubjectsPage } from "./components/ClassSubjectsPage";
import { LearnDetail } from "./components/LearnDetail";
import { EnginePage } from "./components/EnginePage";

export const router = createBrowserRouter([
  { path: "/signin", Component: SignInPage },
  { path: "/change-password", Component: ForceChangePasswordPage },
  { path: "/preview/resource/:resourceId", Component: ResourcePreviewPage },
  { path: "/preview/quiz/:chapterId", Component: () => <QuestionPreviewPage source="quizbank" /> },
  { path: "/preview/practice/:chapterId", Component: () => <QuestionPreviewPage source="practice" /> },
  { path: "/preview/quizzes/:quizId", Component: () => <QuestionPreviewPage source="quiz" /> },
  { path: "/preview/presentation/:subjectId/:unitId/:chapterId", Component: PresentationFramePage },
  { path: "/preview/lesson/:subjectId/:unitId/:chapterId", Component: LearnDetail },
  {
    path: "/",
    Component: ProtectedRoute,
    children: [
    { path: "engine", Component: EnginePage },
    {
      path: "/",
      Component: RootLayout,
      children: [
      { index: true, Component: ClassesPage },
      { path: "classes", Component: ClassesGroupedPage },
      { path: "classes/:classId", Component: ClassSubjectsPage },
      { path: "classes/:classId/subjects/:subjectId", Component: SubjectPage },
      { path: "classes/:classId/subjects/:subjectId/quizzes", Component: QuizListPage },
      { path: "classes/:classId/subjects/:subjectId/quizzes/:quizId", Component: QuizAuthorPage },
      { path: "classes/:classId/subjects/:subjectId/quizzes/:quizId/results", Component: QuizResultsPage },
      { path: "classes/:classId/subjects/:subjectId/quizzes/:quizId/results/:studentId", Component: QuizStudentReviewPage },
      { path: "classes/:classId/subjects/:subjectId/quizzes/:quizId/import", Component: ImportQuizQuestionsPage },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId", Component: ChapterPlanDetail },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId/edit", Component: ChapterEditor },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId/edit/import", Component: ImportPartsPage },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId/edit/import-objectives", Component: ImportObjectivesPage },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId/edit/import-checkpoint", Component: ImportCheckpointPage },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId/edit/import-read", Component: ImportReadPage },
      { path: "classes/:classId/subjects/:subjectId/learn/:unitId/:chapterId", Component: ChapterEditor },
      { path: "classes/:classId/subjects/:subjectId/learn/:unitId/:chapterId/import", Component: ImportPartsPage },
      { path: "classes/:classId/subjects/:subjectId/learn/:unitId/:chapterId/import-objectives", Component: ImportObjectivesPage },
      { path: "classes/:classId/subjects/:subjectId/learn/:unitId/:chapterId/import-checkpoint", Component: ImportCheckpointPage },
      { path: "classes/:classId/subjects/:subjectId/learn/:unitId/:chapterId/import-read", Component: ImportReadPage },
      { path: "classes/:classId/subjects/:subjectId/practice/:unitId/:chapterId", Component: PracticeDetail },
      { path: "classes/:classId/subjects/:subjectId/practice/:unitId/:chapterId/import", Component: ImportPracticeQuestionsPage },
      { path: "classes/:classId/subjects/:subjectId/quiz/:unitId/:chapterId", Component: QuizBankPage },
      { path: "classes/:classId/subjects/:subjectId/quiz/:unitId/:chapterId/import", Component: ImportQuizBankPage },
      { path: "classes/:classId/subjects/:subjectId/resources/:unitId/:chapterId", Component: ResourceDetail },
      { path: "classes/:classId/subjects/:subjectId/resources/:unitId/:chapterId/import", Component: ImportResourcesPage },
      { path: "classes/:classId/subjects/:subjectId/bibliography", Component: BibliographyPage },
      { path: "classes/:classId/subjects/:subjectId/bibliography/:sourceId", Component: BibliographyAuthorPage },
      { path: "classes/:classId/subjects/:subjectId/bibliography/:sourceId/import", Component: ImportBibliographyJsonPage },
      { path: "classes/:classId/subjects/:subjectId/presentation/:unitId/:chapterId", Component: PresentationFramePage },
      { path: "classes/:classId/subjects/:subjectId/:mode/import", Component: ImportUnitsPage },
      { path: "classes/:classId/subjects/:subjectId/:mode", Component: TopicListPage },
      { path: "profile", Component: ProfilePage },
      { path: "subjects", Component: SubjectSelectionPage },
      { path: "subjects/:subjectId", Component: SubjectPage },
      { path: "subjects/:subjectId/quizzes", Component: QuizListPage },
      { path: "subjects/:subjectId/students", Component: SubjectStudentsPage },
      { path: "subjects/:subjectId/students/:studentId", Component: StudentDetailPage },
      { path: "subjects/:subjectId/leaderboard", Component: SubjectLeaderboardPage },
      { path: "subjects/:subjectId/schedule", Component: SchedulePage },
      { path: "subjects/:subjectId/quizzes/:quizId", Component: QuizAuthorPage },
      { path: "subjects/:subjectId/quizzes/:quizId/results", Component: QuizResultsPage },
      { path: "subjects/:subjectId/quizzes/:quizId/results/:studentId", Component: QuizStudentReviewPage },
      { path: "subjects/:subjectId/quizzes/:quizId/import", Component: ImportQuizQuestionsPage },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId", Component: ChapterPlanDetail },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit", Component: ChapterEditor },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/import", Component: ImportPartsPage },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/import-objectives", Component: ImportObjectivesPage },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/objectives", Component: ObjectivesPage },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/objectives/import", Component: ImportObjectiveOverviewPage },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/objectives/import-image", Component: ImportObjectiveImagePage },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/import-checkpoint", Component: ImportCheckpointPage },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/import-read", Component: ImportReadPage },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId", Component: ChapterEditor },
      { path: "subjects/:subjectId/study/:unitId/:chapterId", Component: LearnDetail },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/import", Component: ImportPartsPage },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/import-objectives", Component: ImportObjectivesPage },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/objectives", Component: ObjectivesPage },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/objectives/import", Component: ImportObjectiveOverviewPage },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/objectives/import-image", Component: ImportObjectiveImagePage },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/import-checkpoint", Component: ImportCheckpointPage },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/import-read", Component: ImportReadPage },
      { path: "subjects/:subjectId/practice/:unitId/:chapterId", Component: PracticeDetail },
      { path: "subjects/:subjectId/quiz/:unitId/:chapterId", Component: QuizBankPage },
      { path: "subjects/:subjectId/quiz/:unitId/:chapterId/import", Component: ImportQuizBankPage },
      { path: "subjects/:subjectId/practice/:unitId/:chapterId/import", Component: ImportPracticeQuestionsPage },
      { path: "subjects/:subjectId/:mode/import", Component: ImportUnitsPage },
      { path: "subjects/:subjectId/resources/:unitId/:chapterId", Component: ResourceDetail },
      { path: "subjects/:subjectId/resources/:unitId/:chapterId/import", Component: ImportResourcesPage },
      { path: "subjects/:subjectId/bibliography", Component: BibliographyPage },
      { path: "subjects/:subjectId/bibliography/:sourceId", Component: BibliographyAuthorPage },
      { path: "subjects/:subjectId/bibliography/:sourceId/import", Component: ImportBibliographyJsonPage },
      { path: "subjects/:subjectId/:mode", Component: TopicListPage },
      { path: "meet", Component: MeetPage },
      { path: "presentation", Component: PresentationPage },
      { path: "presenter", Component: PresenterPage },
      { path: "practice", Component: StandalonePracticePage },
      { path: "demo", Component: DemoTopicListPage },
      { path: "demo/:topicId", Component: PresenterPage },
      { path: "subjects/:subjectId/presentation/:unitId/:chapterId", Component: PresentationFramePage },
      {
        path: "*",
        Component: () => (
          <div className="max-w-7xl mx-auto px-4 md:px-6 py-12 text-center">
            <h1 className="text-4xl font-bold text-slate-800 mb-4">Page Not Found</h1>
            <p className="text-slate-600 mb-8">The page you're looking for doesn't exist.</p>
            <a href="/" className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-600 transition-colors inline-block">
              Go Home
            </a>
          </div>
        ),
      },
    ]}],
  },
]);
