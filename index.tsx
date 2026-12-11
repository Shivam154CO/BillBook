import { registerRootComponent } from 'expo';
import App from './App';
import { registerBillBookWidgets } from './src/widgetSetup';

registerBillBookWidgets();
registerRootComponent(App);
