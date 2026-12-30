import { mount } from 'svelte';
import '../../src/app.css';
import BoardAndListPage from './BoardAndListPage.svelte';

mount(BoardAndListPage, { target: document.getElementById('app')! });
