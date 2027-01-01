import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { AppState, type AppStateStatus } from 'react-native';
import { useDispatch, useSelector, type TypedUseSelectorHook } from 'react-redux';

import { api } from '@/api';

export const store = configureStore({
  reducer: {
    [api.reducerPath]: api.reducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
});

setupListeners(store.dispatch, (dispatch, { onFocus, onFocusLost }) => {
  const onChange = (status: AppStateStatus) => {
    if (status === 'active') dispatch(onFocus());
    else dispatch(onFocusLost());
  };
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;
