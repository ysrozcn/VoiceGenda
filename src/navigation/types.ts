// Auth Stack - Giriş yapmamış kullanıcılar için
export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

// Main Stack - Giriş yapmış kullanıcılar için
export type RootStackParamList = {
  MainTabs: undefined;
  Record: undefined;
  NoteDetail: { noteId: string };
  TopicNotes: { topicId: string };
  Quiz: { quizId: string };
  MindMap: { noteId: string };
  Subscription: undefined;
  EditProfile: undefined;
  StudyBuddyRecord: { documentId: string };
  StudyBuddyAnalysis: { sessionId: string };
  StudyBuddySubscription: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Calendar: undefined;
  Topics: undefined;
  StudyBuddy: undefined;
  Profile: undefined;
};
